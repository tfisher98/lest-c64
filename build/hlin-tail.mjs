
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
