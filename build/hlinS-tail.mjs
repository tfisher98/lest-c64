
// ---- split threshold: pieces under X columns use asmSpan (f = 2 under 64, 1 under 128, 0 beyond); wider are split at the midpoint ----
const fillSplitX = (look, X) => (f, a, b, h) => {
  const A = look(f.d[a], a), B = look(f.d[b], b);
  const span = (l, r, Pl, al, Pr, ar) => {
    h[l] = Pl; h[r] = Pr; const dx = r - l; if (dx < 2) return;
    if (dx >= X) { const m = l + (dx >> 1), sP = Pl + Pr, t = ((al + ar) >> 1) + 2 * (sP & 1), pm = (sP >> 1) + (t >> 2), am = t & 3;
      span(l, m, Pl, al, pm, am); span(m, r, pm, am, Pr, ar); return; }
    asmSpan(Pl, al, Pr, ar, dx, h, l); };
  if (a === b) { h[a] = A.px; return; }
  span(a, b, A.px, A.a, B.px, B.a); };
const HFs = hfBuild(39.90, -4, 'unit'), lk = (d, c) => hfLook(HFs, d, c);
const shipT = cache.map(fr => evalPath(fr, fillStd(M.heightNew, 0, false))).reduce((a, b) => a + b, 0);
for (const X of [64, 96, 128, 160]) {
  const per = cache.map(fr => evalPath(fr, fillSplitX(lk, X))), tot = per.reduce((a, b) => a + b, 0);
  const A = per.reduce((s, v, i) => s + (PATHS[i].half === 'A' ? v : 0), 0);
  console.log(`split at ${String(X).padStart(3)} columns and wider: ${String(tot).padStart(6)} (A ${A} B ${tot - A})  ${(100 * (tot - shipT) / shipT).toFixed(0)}% vs shipping`);
}
