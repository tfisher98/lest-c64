// the plain-Bresenham start: err0 = (m dx) >> 2 and the quarter bits start at 0 at SLOT 1 (not at the first column), against the exact line
let cols = 0, bad = 0, spans = 0, badSp = 0, worst = 0, badWide = 0, colsWide = 0;
for (let dx = 2; dx <= 159; dx++) for (let a = 0; a < 4; a++) for (let da = -3; da <= 3; da++) {
  const aR = a + da; if (aR < 0 || aR > 3) continue;
  for (const dP of [-30, -12, -6, -3, -2, -1, 0, 1, 2, 3, 6, 12, 30]) {
    const fall = dP < 0 || (dP === 0 && da < 0), N = Math.abs(4 * dP + da), T = 4 * dx;
    const E0 = fall ? T - 1 - a * dx : a * dx;
    const m = fall ? 4 - a : a, err0 = Math.min(dx - 1, (m * dx) >> 2);
    const D = Math.abs(dP), e = fall ? -da : da, n = D - (e < 0 ? 1 : 0), f = e & 3;
    const r = (dx - 2) & 3;
    let k = 3 - r, err = err0, y = 0, bd = 0;      // the first column runs in slot k0 = 4 - r (0-based 3 - r)
    for (let i = 1; i < dx; i++) {
      const ref = Math.floor((E0 + N * i) / T);
      const st = (k * f) & 3;
      err += n + (st + f >= 4 ? 1 : 0); k = (k + 1) & 3;
      while (err >= dx) { err -= dx; y++; }
      if (y !== ref) { bd++; worst = Math.max(worst, Math.abs(y - ref)); }
    }
    cols += dx - 1; bad += bd; spans++; if (bd) badSp++;
    if (dx >= 64) { colsWide += dx - 1; badWide += bd; }
  }
}
console.log('spans', spans, 'with a differing column', badSp, (100 * badSp / spans).toFixed(1) + '%', ' columns', cols, 'differing', bad, (100 * bad / cols).toFixed(2) + '%', ' wide (>=64):', (100 * badWide / colsWide).toFixed(2) + '%', ' worst error (px)', worst);
