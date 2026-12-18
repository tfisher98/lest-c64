
// ---- LIN D with the octave index in 1/RES steps of y (8 = as built, 4 = quarters, 2 = halves) ----
const buildQ = (RES, shift) => {
  const T = { RES, a4: 85 }, N = 32 * RES;
  T.cofN = hCos.map(v => Math.round(4 * SL * Math.log2(1 / v)));
  T.TH = [...Array(N)].map((_, ix) => { const t = (ix + .5) / N; return Math.round(160 * t + 160 * (Math.log2(1 + t) - t) + shift); });
  T.TL = [...Array(N)].map((_, i) => Math.max(41, Math.min(255, Math.round(4 * SL * (Math.log2((i + .5) * (32 / N)) - H_SAT)))));   // first cell: y = j, in 1/RES steps
  T.E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.min(254, hExact(k))));
  T.DI = T.E4.map((v, k) => v - (T.E4[k + 1] ?? v));
  return T;
};
const kQ = (T, d, c) => {
  const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
  const ix = ((y & 31) * T.RES) + (m * T.RES >> 3);
  return y < 32 ? T.TL[ix] - T.cofN[c] : 160 * (y >> 5) + T.TH[ix] + T.a4 - T.cofN[c];
};
const lookQ = T => (d, c) => {
  const k4 = Math.max(0, kQ(T, d, c)), kI = k4 >> 2, kq = k4 & 3, V = T.E4[kI] + 2 - Math.round(T.DI[kI] * kq / 4);
  return { px: Math.max(1, Math.min(254, V >> 2)), a: V & 3 };
};
const signedPx = look => { let s = 0, n = 0;
  for (let c = 0; c < NLOG; c += 2) for (let u = 0; u < 400; u++) { const hh = 6 * (100 / 6) ** (u / 399), d = Math.round(2816 * 8 / (hh * hCos[c]));
    if (d < 256 || d >= 24 * 256) continue; const L = look(d, c); s += (4 * L.px + L.a - 2) / 4 - 2816 * 8 / (d * hCos[c]); n++; } return s / n; };
const half3 = PATHS.map(p => p.half);
const shipTot = cache.map(fr => evalPath(fr, fillStd(M.heightNew, 0, false))).reduce((a, b) => a + b, 0);
for (const RES of [8, 4, 2]) {
  let best = null;
  for (let sh = -3; sh <= 3; sh += 0.05) { const T = buildQ(RES, sh), e = Math.abs(signedPx(lookQ(T))); if (!best || e < best.e) best = { e, sh, T }; }
  const look = lookQ(best.T);
  console.log(`\nindex in 1/${RES} of y (${32 * RES} entries per octave table), table shift ${best.sh.toFixed(2)}:  ${accuracy(look)}`);
  for (const [name, fill] of [['asm span', fillSplit(look)], ['ideal line', fillIdealL(look)]]) {
    const per = cache.map(fr => evalPath(fr, fill)), tot = per.reduce((a, b) => a + b, 0);
    const A = per.reduce((s, v, i) => s + (half3[i] === 'A' ? v : 0), 0);
    console.log(`   ${name.padEnd(11)} ${String(tot).padStart(6)} (A ${A} B ${tot - A})  ${(100 * (tot - shipTot) / shipTot).toFixed(0)}% vs shipping`);
  }
}
