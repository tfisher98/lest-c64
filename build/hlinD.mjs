// hbuilt.mjs -- the AS-BUILT HFRAC pipeline (src/build-iray.mjs: hfBuild, castRay's hzLg, interpSpan's setup), in integers,
// against the references and the idealised model candidates, on all 120 paths (hrank.mjs's poses and returns metric).
//   node build/hbuilt.mjs            (run from the repo root)
import * as M from './hmodel.mjs';
import { PATHS } from './paths.mjs';
const NLOG = M.NLOG, hCos = M.hCos;
const nJofY = y => y < 64 ? y : y < 96 ? 64 + (y - 64) * 2 : y < 128 ? 128 + (y - 96) * 4 : y < 160 ? 256 + (y - 128) * 8 : 512 + (y - 160) * 16;
const nBinW = y => y < 64 ? 1 : y < 96 ? 2 : y < 128 ? 4 : y < 160 ? 8 : 16;
const nBASE = i => i < 2 ? i * 32 : i < 4 ? 64 + (i - 2) * 16 : i < 8 ? 96 + (i - 4) * 8 : i < 16 ? 128 + (i - 8) * 4 : 160 + (i - 16) * 2;
const nSHIFT = i => i < 2 ? 3 : i < 4 ? 4 : i < 8 ? 5 : i < 16 ? 6 : 7;
const H_SAT = Math.log2(2816 / 254), H_LC = Math.log2(Math.min(...hCos));

// ---- hfBuild, as in the builder (S the builder printed: 39.90) ----
const hfBuild = (S, bias, offMode = 'unit') => {
  const k0 = H_SAT + H_LC - 1 / S, lgk = j => S * (Math.log2(j) - k0 + H_LC);
  const off = m => offMode === 'unit' ? m : Math.round(8 * ((m + .5) / 8 - .5) * S * 1.4427 / 45);
  const LF = [...Array(176)].map((_, y) => Math.max(0, Math.round(8 * lgk(nJofY(y) + nBinW(y) / 2)) + bias + (offMode === 'unit' ? 0 : 0)));
  const cof8 = hCos.map(v => Math.round(8 * S * (Math.log2(v) - H_LC)));
  const E4 = [...Array(257)].map((_, k) => Math.round(4 * Math.max(1, Math.min(254, 2816 / 2 ** (Math.min(k, 255) / S + k0)))));
  const dI = [...Array(256)].map((_, k) => E4[k] - E4[k + 1]);
  const NDI = Math.max(...dI) + 1;
  const dq = [...Array(NDI * 8)].map((_, i) => 18 - Math.round((i >> 3) * (i & 7) / 8));
  return { kI: LF.map(v => v >> 3), fy: LF.map(v => v & 7), cI: cof8.map(v => v >> 3), cF: cof8.map(v => v & 7),
    eHi: E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo: E4.slice(0, 256).map(v => v & 3), dI8: dI.map(d => d * 8), dq, off };
};
// castRay's lookup: d (8.8) and column -> { px: colH, a: colHF }
const hfLook = (HF, d, c) => {
  const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
  const f = HF.fy[y] + HF.off(m) + HF.cF[c], q = f & 7, k = Math.min(255, HF.kI[y] + HF.cI[c] + (f >> 3));
  const A = HF.eLo[k] + HF.dq[HF.dI8[k] + q]; return { px: HF.eHi[k] + (A >> 2), a: A & 3 };
};
// interpSpan's setup and loop for a run [a, b]: P/a at both ends in, the interior columns out
const asmSpan = (PL, aL, PR, aR, dx, out, a) => {
  if (dx < 2) return;
  let da = aR - aL, dP = PR - PL, neg, dy = Math.abs(dP);
  neg = dP < 0 || (dP === 0 && da < 0);
  let N, T = dx, base;
  if (dy >= 64) { N = dy; base = dx >> 2; }
  else {
    const mag = (4 * dy + (neg ? -da : da)) & 255;
    if (dx < 64) { N = mag; T = 4 * dx; base = dx; }
    else if (dx < 128) { N = (mag >> 1) + (mag & 1); T = 2 * dx; base = dx >> 1; }
    else { N = (mag >> 2) + ((mag >> 1) & 1); T = dx; base = dx >> 2; }
  }
  const ap = neg ? 4 - aL : aL;
  let err = ap * base - (neg ? 1 : 0), h = PL;
  for (let i = 1; i < dx; i++) { err += N; while (err >= T) { err -= T; h += neg ? -1 : 1; } out[a + i] = h; }
};

// ---- poses and casts (hrank.mjs) ----
const levels = {};
const castFrames = (p, poses) => { const L = levels[p.id] ??= M.loadLevel(p.id); const frames = [];
  for (const s of poses) { const face = [], d = [];
    for (let c = 0; c < NLOG; c++) { const r = M.castInt(L, s.px16, s.py16, s.paq + M.rayOffQ[c]);
      face.push(r ? L.runId(r.cx, r.cy, r.side) : 'none'); d.push(Math.min(24 * 256 - 1, Math.max(1, r.d256))); }
    const runs = []; for (let a = 0; a < NLOG;) { let b = a; while (b + 1 < NLOG && face[b + 1] === face[a]) b++; runs.push([a, b]); a = b + 1; }
    frames.push({ d, runs }); }
  return frames; };
const synth = p => { const a = (p.pa + p.turn) / 256 * 2 * Math.PI, out = [];
  for (let t = 0; t < p.bench; t++) out.push({ px16: Math.round(p.x * 256 + t * p.step * 4 * Math.cos(a)), py16: Math.round(p.y * 256 + t * p.step * 4 * Math.sin(a)), paq: p.pa * 4 });
  return out; };
const cache = PATHS.map(p => castFrames(p, synth(p)));

// returns: fill(f, a, b, h) writes a run's heights into h
const evalPath = (frames, fill) => {
  const prev = new Int32Array(520).fill(-1), cur = new Int32Array(520), len = new Int32Array(520), h = new Array(160), top = new Array(160);
  let n = 0, first = true;
  for (const f of frames) {
    for (const [a, b] of f.runs) fill(f, a, b, h);
    for (let c = 0; c < 160; c++) top[c] = 100 - Math.min(h[c], 100);
    for (let tc = 0; tc < 40; tc++) for (let r = 0; r < 13; r++) { let sig = 0;
      for (let j = 0; j < 4; j++) { let v = 8 * r + 8 - top[tc * 4 + j]; v = v < 0 ? 0 : v > 8 ? 8 : v; sig = sig * 9 + v; }
      const i = tc * 13 + r;
      if (first) { cur[i] = sig; len[i] = 1; } else if (sig === cur[i]) len[i]++; else { if (prev[i] === sig && len[i] <= 8) n++; prev[i] = cur[i]; cur[i] = sig; len[i] = 1; } }
    first = false; }
  return 2 * n; };
const fillStd = (look, qb, endInt) => (f, a, b, h) => {
  const qz = qb === 0 ? Math.round : v => Math.floor(v * 2 ** qb + 0.5) / 2 ** qb;
  const hA = qz(look(f.d[a], a)), hB = endInt ? Math.round(look(f.d[b], b)) : qz(look(f.d[b], b));
  for (let i = a; i <= b; i++) h[i] = b === a ? Math.round(hA) : Math.round(hA + (hB - hA) * (i - a) / (b - a)); };
const fillAsm = HF => (f, a, b, h) => {
  const A = hfLook(HF, f.d[a], a), B = hfLook(HF, f.d[b], b);
  h[a] = A.px; h[b] = B.px; asmSpan(A.px, A.a, B.px, B.a, b - a, h, a); };
// the same lookup but the span as an ideal real-valued line between the quarter-pixel ends
const fillAsmIdeal = HF => (f, a, b, h) => {
  const A = hfLook(HF, f.d[a], a), B = hfLook(HF, f.d[b], b), hA = (4 * A.px + A.a - 2) / 4, hB = (4 * B.px + B.a - 2) / 4;
  for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(hA + (hB - hA) * (i - a) / (b - a)); };
// the lookup's own colH with the old integer span (stage A)
const fillAsmInt = HF => (f, a, b, h) => {
  const A = hfLook(HF, f.d[a], a), B = hfLook(HF, f.d[b], b);
  for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(A.px + (B.px - A.px) * (i - a) / (b - a)); };

// =====================================================================================================================
// THE LINEAR-ADJUSTMENT SCHEME (pasted notes: y ~ rn*32 + 2^-lrn*jlo ; k ~ 1.25y + adj + cof + a ; h ~ 135 - k + ecur[k])
//   z8  = 1.25 * y in 1/8 steps, y = nBASE(H) + Lo>>sh kept to 3 fraction bits:  10*nBASE(H) + v + (v>>2),  v = Lo>>(sh-3)
//   k4  = (z8>>1) + adj4[z mod 40, quarter steps] + cof4[c] + a4        (6.2: quarter steps of k)
//   h4  = 540 - k4 + ecur4(k4)       ecur(k) = h(k) + k - 135, h(k) = 254 * 2^(-k/S), S = 40
//   A: ecur stored 7.1 on 8.1 arguments (512 bytes), a quarter step is the sum of its two neighbours
//   B: per-segment line taken out of ecur (slope in quarter px per k), the rest 6.2 on 8.1 arguments, a quarter step the mean
//   C: ideal exp (front end only)
//   V = h4 + 2 = 4*colH + colHF, as before.
// =====================================================================================================================
const SL = 40;
const hExact = k => 254 * 2 ** (-k / SL);
const ecurF = k => hExact(k) + k - 135;
const buildLin = (variant, opt = {}) => {
  const T = { variant };
  T.cof4 = hCos.map(v => -Math.round(4 * SL * Math.log2(1 / v)));   // cos only ever lowers k: signed, 0..-11
  const lateAdj = i => { const t = (i + .5) / 160; return 40 * (Math.log2(1 + t) - t); };
  T.adjLate = [...Array(160)].map((_, i) => Math.round(4 * lateAdj(i)));
  T.adjLow = [...Array(160)].map((_, i) => { const z = (i + .5) / 4, y = z / 1.25; return Math.max(-44, Math.round(4 * (SL * (Math.log2(Math.max(y, .5)) - H_SAT) - z))); });
  T.a4 = Math.round(4 * (SL * (5 - H_SAT) - 40));          // ~21.4 -> 86 quarters; recalibrated below
  if (variant === 'A') {
    T.E2 = [...Array(520)].map((_, i) => Math.max(0, Math.min(255, Math.round(2 * ecurF(i / 2)))));
  } else if (variant === 'B') {
    const SEG = opt.seg || 40, nseg = Math.ceil(260 / SEG); T.SEG = SEG; T.C4 = []; T.t4 = []; T.R = [];
    for (let s = 0; s < nseg; s++) {
      const k0 = s * SEG, pts = [...Array(2 * SEG + 2)].map((_, i) => [k0 + i / 2, ecurF(k0 + i / 2)]);
      let best = null;
      for (let t4 = -40; t4 <= 40; t4++) {
        const r = pts.map(([k, e]) => e - t4 / 4 * (k - k0)), lo = Math.min(...r), hi = Math.max(...r);
        if (!best || hi - lo < best.w) best = { w: hi - lo, t4, lo };
      }
      T.t4.push(best.t4); T.C4.push(Math.round(4 * best.lo));
      T.R.push(pts.map(([k, e]) => Math.max(0, Math.min(255, Math.round(4 * (e - best.t4 / 4 * (k - k0) - best.lo))))));
    }
    T.Rmax = Math.max(...T.R.flat());
  }
  return T;
};
const linK4 = (T, d, c) => {
  const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), v = Lo >> (sh - 3), z8 = 10 * nBASE(H) + v + (v >> 2), i = z8 >> 1;
  const adj = z8 < 320 ? T.adjLow[i] : T.adjLate[i % 160] + T.a4;
  return i + adj + T.cof4[c];
};
const linH4 = (T, k4) => {
  k4 = Math.max(0, Math.min(1000, k4));
  const idx = k4 >> 1, odd = k4 & 1; let e4;
  if (T.variant === 'C') return Math.round(4 * hExact(k4 / 4));            // ideal exp: front end only
  if (T.variant === 'A') e4 = odd ? T.E2[idx] + T.E2[idx + 1] : 2 * T.E2[idx];
  else {
    const s = Math.min(T.t4.length - 1, Math.floor(k4 / (4 * T.SEG))), j = k4 - 4 * s * T.SEG, ij = j >> 1, R = T.R[s];
    const r = odd ? (R[ij] + R[ij + 1] + 1) >> 1 : R[ij];   // 6.2
    e4 = T.C4[s] + ((T.t4[s] * j + 2) >> 2) + r;
  }
  return 540 - k4 + e4;
};
const linLook = T => (d, c) => { const V = Math.max(4, Math.min(4 * 254 + 3, linH4(T, linK4(T, d, c)) + 2)); return { px: V >> 2, a: V & 3 }; };
// calibrate a4 so the signed k error is zero (log-uniform over the d the game uses)
const calibrate = T => {
  let s = 0, n = 0;
  for (let c = 0; c < NLOG; c += 3) for (let H = 1; H < 24; H++) for (let Lo = 0; Lo < 256; Lo += 7) {
    const d = H * 256 + Lo, j = d / 8;
    const kt = 4 * SL * (Math.log2(j) - H_SAT + Math.log2(hCos[c])); if (kt < 8 || kt > 900) continue;
    s += kt - linK4(T, d, c); n++;
  }
  T.a4 += Math.round(s / n); T.calErr = s / n; return T;
};

// ---- the span: as built (stage C, midpoint split) on whatever lookup ----
const fillSplit = look => (f, a, b, h) => {
  const A = look(f.d[a], a), B = look(f.d[b], b);
  const span = (l, r, Pl, al, Pr, ar) => {
    h[l] = Pl; h[r] = Pr; const dx = r - l; if (dx < 2) return;
    if (dx >= 64) {
      const m = l + (dx >> 1), sP = Pl + Pr, t = ((al + ar) >> 1) + 2 * (sP & 1), pm = (sP >> 1) + (t >> 2), am = t & 3;
      span(l, m, Pl, al, pm, am); span(m, r, pm, am, Pr, ar); return;
    }
    asmSpan(Pl, al, Pr, ar, dx, h, l);
  };
  if (a === b) { h[a] = A.px; return; }
  span(a, b, A.px, A.a, B.px, B.a);
};
const fillIdealL = look => (f, a, b, h) => {
  const A = look(f.d[a], a), B = look(f.d[b], b), hA = (4 * A.px + A.a - 2) / 4, hB = (4 * B.px + B.a - 2) / 4;
  for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(hA + (hB - hA) * (i - a) / (b - a));
};

// ---- accuracy vs exact (px), log-uniform h in 6..100 ----
const accuracy = look => {
  let s = 0, ab = 0, sq = 0, mx = 0, n = 0;
  for (let c = 0; c < NLOG; c += 2) for (let u = 0; u < 400; u++) {
    const hh = 6 * (100 / 6) ** (u / 399), d = Math.round(2816 * 8 / (hh * hCos[c]));
    if (d < 256 || d > 24 * 256 - 1) continue;
    const L = look(d, c), got = (4 * L.px + L.a - 2) / 4, ex = 2816 * 8 / (d * hCos[c]), e = got - ex;
    s += e; ab += Math.abs(e); sq += e * e; mx = Math.max(mx, Math.abs(e)); n++;
  }
  return `signed ${(s / n).toFixed(3)}  |err| ${(ab / n).toFixed(3)}  rms ${Math.sqrt(sq / n).toFixed(3)}  max ${mx.toFixed(2)}`;
};

const CANDS2 = [];
const add2 = (name, fill, look) => CANDS2.push({ name, fill, look });
const HFb = hfBuild(39.90, -4, 'unit'), hfL = (d, c) => hfLook(HFb, d, c);
add2('ref shipping (rcp-up tip, int tables)', fillStd(M.heightNew, 0, false));
add2('ref exact, 4 fraction bits', fillStd((d, c) => Math.min(254, 2816 * 8 / (d * hCos[c])), 4, false));
add2('as built stage C (HFRAC=2 + split), bias -4', fillSplit(hfL), hfL);
add2('as built lookup + ideal line, bias -4', fillAsmIdeal(HFb), hfL);
const TA = calibrate(buildLin('A')), TB = calibrate(buildLin('B')), TC = calibrate(buildLin('C'));
const lA = linLook(TA), lB = linLook(TB), lC = linLook(TC);
add2('LIN C  ideal exp, front end only: asm span', fillSplit(lC), lC);
add2('LIN C  ideal exp, front end only: ideal line', fillIdealL(lC), lC);
add2('LIN A  ecur 7.1 / 512 B: asm span', fillSplit(lA), lA);
add2('LIN A  ecur 7.1 / 512 B: ideal line', fillIdealL(lA), lA);
add2('LIN B  ecur 6.2 + tilt per 40: asm span', fillSplit(lB), lB);
add2('LIN B  ecur 6.2 + tilt per 40: ideal line', fillIdealL(lB), lB);
console.log(`calibration a4: A ${TA.a4} (err ${TA.calErr.toFixed(2)}), B ${TB.a4}, C ${TC.a4} quarter-k;  B: residual max ${(TB.Rmax / 4).toFixed(1)} px (6.2 holds 63.75), tilts t4 ${TB.t4.join(',')}`);
console.log(`adjLate 0..${Math.max(...TA.adjLate)} quarters; adjLow ${Math.min(...TA.adjLow)}..${Math.max(...TA.adjLow)}; cof4 ${Math.min(...TA.cof4)}..0\n`);
console.log('ACCURACY vs exact (px), h 6..100:');
for (const c of CANDS2) if (c.look) console.log(`  ${c.name.padEnd(48)} ${accuracy(c.look)}`);
const half2 = PATHS.map(p => p.half);
const res2 = CANDS2.map(c => {
  const per = cache.map(fr => evalPath(fr, c.fill));
  return { ...c, per, tot: per.reduce((a, b) => a + b, 0),
    A: per.reduce((s, v, i) => s + (half2[i] === 'A' ? v : 0), 0), B: per.reduce((s, v, i) => s + (half2[i] === 'B' ? v : 0), 0) };
});
console.log(`\nSHIMMER MODEL, ${PATHS.length} paths:`);
for (const r of res2) console.log(`  ${r.name.padEnd(48)} ${String(r.tot).padStart(6)}  (A ${String(r.A).padStart(5)} B ${String(r.B).padStart(5)})  ${(100 * (r.tot - res2[0].tot) / res2[0].tot).toFixed(0).padStart(4)}% vs shipping`);

// ---- LIN D: the tightened lookup, all in bytes. ix = 8*(y mod 32)+m (y to 1/8), T[ix] in quarters of k (the 1.25 inside the table),
// U = T - cofN, kI = KB + (U>>2), kq = U&3, then the old back end: E4[kI] + 2 - round(DI[kI]*kq/4) ----
const buildD = (shift = 0) => {
  const T = { a4: 85 };
  T.cofN = hCos.map(v => Math.round(4 * SL * Math.log2(1 / v)));
  const th = ix => { const t = (ix + .5) / 256; return 160 * t + 160 * (Math.log2(1 + t) - t) + shift; };
  T.TH = [...Array(256)].map((_, ix) => Math.round(th(ix)));
  T.TL = [...Array(256)].map((_, lo) => Math.max(41, Math.min(255, Math.round(4 * SL * (Math.log2((lo + .5) / 8) - H_SAT)))));
  T.E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.min(254, hExact(k))));
  T.DI = T.E4.map((v, k) => v - (T.E4[k + 1] ?? v));
  return T;
};
const kD = (T, d, c) => {
  const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
  const ix = ((y & 31) << 3) | m;
  return y < 32 ? T.TL[Lo] - T.cofN[c] : 160 * (y >> 5) + T.TH[ix] + T.a4 - T.cofN[c];
};
const lookD = T => (d, c) => {
  const k4 = Math.max(0, kD(T, d, c)), kI = k4 >> 2, kq = k4 & 3, V = T.E4[kI] + 2 - Math.round(T.DI[kI] * kq / 4);
  return { px: Math.max(1, Math.min(254, V >> 2)), a: V & 3 };
};
let TD = buildD();
{ let s = 0, n = 0;
  for (let c = 0; c < NLOG; c += 3) for (let H = 1; H < 24; H++) for (let Lo = 0; Lo < 256; Lo += 7) { const d = H * 256 + Lo;
    const kt = 4 * SL * (Math.log2(d / 8) - H_SAT + Math.log2(hCos[c])); if (kt < 8 || kt > 900) continue; s += kt - kD(TD, d, c); n++; }
  const sh = s / n; TD = buildD(sh); s = 0; n = 0; for (let c = 0; c < NLOG; c += 3) for (let H = 1; H < 24; H++) for (let Lo = 0; Lo < 256; Lo += 7) { const d = H * 256 + Lo; const kt = 4 * SL * (Math.log2(d / 8) - H_SAT + Math.log2(hCos[c])); if (kt < 8 || kt > 900) continue; s += kt - kD(TD, d, c); n++; } console.log('LIN D table shift', sh.toFixed(2), 'residual mean err', (s / n).toFixed(2)); }
const lD = lookD(TD);
{ const rows = [['LIN D (y-indexed, 8-bit, dq back end): asm span', fillSplit(lD)], ['LIN D: ideal line', fillIdealL(lD)]];
  console.log('accuracy D:', accuracy(lD));
  for (const [name, fill] of rows) { const per = cache.map(fr => evalPath(fr, fill)); const tot = per.reduce((a, b) => a + b, 0);
    const A = per.reduce((s, v, i) => s + (half2[i] === 'A' ? v : 0), 0), B = tot - A;
    console.log(`  ${name.padEnd(52)} ${String(tot).padStart(6)} (A ${A} B ${B}) ${(100 * (tot - res2[0].tot) / res2[0].tot).toFixed(0)}% vs shipping`); } }
