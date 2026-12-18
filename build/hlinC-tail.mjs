
// ---- wide spans at HALF-pixel precision with the rounding of the slope CENTRED (no split under 128; split above) ----
const asmSpanC = (PL, aL, PR, aR, dx, out, a, centre) => {
  if (dx < 2) return;
  let da = aR - aL, dP = PR - PL, neg, dy = Math.abs(dP);
  neg = dP < 0 || (dP === 0 && da < 0);
  let N, T, base, mag = 0, f = 2;
  if (dy >= 64) { N = dy; base = dx >> 2; T = dx; f = 0; }
  else {
    mag = (4 * dy + (neg ? -da : da)) & 255;
    if (dx < 64) { N = mag; T = 4 * dx; base = dx; }
    else { N = (mag >> 1) + (mag & 1); T = 2 * dx; base = dx >> 1; f = 1; }
  }
  const ap = neg ? 4 - aL : aL;
  let err = ap * base - (neg ? 1 : 0), h = PL;
  if (f === 1 && centre && (mag & 1)) err = Math.max(0, Math.min(T - 1, err - (dx >> 2)));     // N rounded up by half a unit: start lower by half the drift
  for (let i = 1; i < dx; i++) { err += N; while (err >= T) { err -= T; h += neg ? -1 : 1; } out[a + i] = h; }
};
const fillSplitC = (look, X, centre) => (f, a, b, h) => {
  const A = look(f.d[a], a), B = look(f.d[b], b);
  const span = (l, r, Pl, al, Pr, ar) => {
    h[l] = Pl; h[r] = Pr; const dx = r - l; if (dx < 2) return;
    if (dx >= X) { const m = l + (dx >> 1), sP = Pl + Pr, t = ((al + ar) >> 1) + 2 * (sP & 1), pm = (sP >> 1) + (t >> 2), am = t & 3;
      span(l, m, Pl, al, pm, am); span(m, r, pm, am, Pr, ar); return; }
    asmSpanC(Pl, al, Pr, ar, dx, h, l, centre); };
  if (a === b) { h[a] = A.px; return; }
  span(a, b, A.px, A.a, B.px, B.a); };
const HFc = hfBuild(39.90, -4, 'unit'), lc = (d, c) => hfLook(HFc, d, c);
const shipC = cache.map(fr => evalPath(fr, fillStd(M.heightNew, 0, false))).reduce((a, b) => a + b, 0);
for (const [X, centre] of [[64, false], [72, true], [80, true], [88, true], [80, false]]) {
  const per = cache.map(fr => evalPath(fr, fillSplitC(lc, X, centre))), tot = per.reduce((a, b) => a + b, 0);
  const A = per.reduce((s, v, i) => s + (PATHS[i].half === 'A' ? v : 0), 0);
  console.log(`split >= ${String(X).padStart(3)}, slope rounding ${centre ? 'CENTRED' : 'plain   '}: ${String(tot).padStart(6)} (A ${A} B ${tot - A})  ${(100 * (tot - shipC) / shipC).toFixed(0)}% vs shipping`);
}
