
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
