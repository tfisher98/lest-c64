// the start error as a plain Bresenham offset: err0 = (m dx) >> 2 (m = a, or 4 - a falling; dx - 1 at most), s = 0 -- against the exact line
let cols = 0, bad = 0, spans = 0, badSp = 0, worst = 0;
for (let dx = 2; dx <= 159; dx++) for (let a = 0; a < 4; a++) for (let da = -3; da <= 3; da++) {
  const aR = a + da; if (aR < 0 || aR > 3) continue;
  for (const dP of [-30, -12, -6, -3, -2, -1, 0, 1, 2, 3, 6, 12, 30]) {
    const fall = dP < 0 || (dP === 0 && da < 0), N = Math.abs(4 * dP + da), T = 4 * dx;
    const E0 = fall ? T - 1 - a * dx : a * dx;
    const m = fall ? 4 - a : a, err0 = Math.min(dx - 1, (m * dx) >> 2);
    const D = Math.abs(dP), e = fall ? -da : da, n = D - (e < 0 ? 1 : 0), f = e & 3;
    let err = err0, s = 0, y = 0, bd = 0;
    for (let i = 1; i < dx; i++) {
      const ref = Math.floor((E0 + N * i) / T);
      s += f; let add = n; if (s >= 4) { add++; s &= 3; } err += add; while (err >= dx) { err -= dx; y++; }
      if (y !== ref) { bd++; worst = Math.max(worst, Math.abs(y - ref)); }
    }
    cols += dx - 1; bad += bd; spans++; if (bd) badSp++;
  }
}
console.log('spans', spans, 'with a differing column', badSp, (100 * badSp / spans).toFixed(1) + '%', ' columns', cols, 'differing', bad, (100 * bad / cols).toFixed(2) + '%', ' worst error (px)', worst);
