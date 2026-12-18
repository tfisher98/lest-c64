// runfill.mjs -- the run-length (span based) Bresenham for the wide spans (dx >= 64), as the asm will do it, against the exact line.
//   node build/runfill.mjs
// Line: P(i) = PL +- floor((e0 + N i) / T), i = 1 .. dx-1, T = 4 dx, N = 4|dP| +- da (quarter pixels), e0 = aL dx (rising) or (4 - aL) dx - 1 (falling).
// Steps land at i_k = ceil((k T - e0) / N); the gaps are q or q+1 (q, r = T divmod N), tracked with c, the overshoot: c < r -> q+1, c += N - r; else q, c -= r.

// 7-step restoring division of a 10-bit dividend by N (5..255), quotient < 128: what hfDiv does
const div7 = (t, N) => {
  let rem = t >> 7, lo = (t << 1) & 255, q = 0;               // rem = the top bits; lo holds the low 7 bits at 7..1
  for (let k = 0; k < 7; k++) {
    const bit = (lo >> 7) & 1; lo = (lo << 1) & 255;
    let r2 = rem * 2 + bit;                                      // may exceed 255: the carry of the rol
    if (r2 >= N) { r2 -= N; q = (q << 1) | 1; } else q = q << 1;
    rem = r2;
  }
  return { q, r: rem };
};

export const runFill = (PL, aL, PR, aR, dx) => {
  const da = aR - aL, dP = PR - PL, neg = dP < 0 || (dP === 0 && da < 0), dy = Math.abs(dP);
  if (dy >= 64) return null;                                     // the split path
  const N = 4 * dy + (neg ? -da : da);
  if (N >= 1 && N <= 4) return null;                             // the split path (at most one step)
  const out = new Array(dx + 1), inc = neg ? -1 : 1;
  if (N === 0) { for (let i = 1; i < dx; i++) out[i] = PL; return out; }
  const T = 4 * dx, k = neg ? aL : 4 - aL, t1 = k * dx + (neg ? 1 : 0);      // T - e0
  const a = div7(t1, N), b = div7(T, N);
  const i1 = a.q + (a.r > 0 ? 1 : 0);
  let c = a.r > 0 ? N - a.r : 0;
  const q = b.q, r = b.r;
  let x = 1, v = PL, len = i1 - 1;
  for (;;) {
    const rem = dx - x;                                          // columns left: x .. dx-1
    if (len > rem) len = rem;
    for (let j = 0; j < len; j++) out[x + j] = v;
    x += len;
    if (x >= dx) break;
    v += inc;
    if (c < r) { len = q + 1; c = c + N - r; } else { len = q; c = c - r; }
  }
  return out;
};

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('runfill.mjs')) {
  let n = 0, bad = 0, skipped = 0, first = null;
  for (let dx = 64; dx <= 159; dx++) for (let aL = 0; aL < 4; aL++) for (let aR = 0; aR < 4; aR++) for (let dP = -63; dP <= 63; dP++) {
    const PL = 100, PR = PL + dP, got = runFill(PL, aL, PR, aR, dx);
    if (!got) { skipped++; continue; }
    const da = aR - aL, neg = dP < 0 || (dP === 0 && da < 0), N = 4 * Math.abs(dP) + (neg ? -da : da), T = 4 * dx, e0 = neg ? (4 - aL) * dx - 1 : aL * dx;
    n++;
    for (let i = 1; i < dx; i++) { const want = PL + (neg ? -1 : 1) * Math.floor((e0 + N * i) / T); if (got[i] !== want) { bad++; first ??= { dx, aL, aR, dP, i, got: got[i], want }; break; } }
  }
  console.log(`checked ${n} spans (skipped ${skipped} for the split path): ${bad} wrong`, first ?? '');
}
