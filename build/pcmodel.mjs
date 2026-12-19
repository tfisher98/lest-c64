// the HFPC setup + group loop as the asm does it, against the exact line P +- floor((E0 + N i) / 4dx), N = 4 dP + da
let bad = 0, tot = 0, first = null;
const PAT = (r, s, f) => { let u = (s + (r + 1) * f) & 3, m = 0; for (let k = 0; k < 4; k++) { if (u + f >= 4) m |= 1 << k; u = (u + f) & 3; } return m; };
for (let dx = 2; dx <= 159; dx++) for (let a = 0; a < 4; a++) for (let da = -3; da <= 3; da++) {
  const aR = a + da; if (aR < 0 || aR > 3) continue;
  for (const dP of [-254, -130, -64, -63, -20, -5, -2, -1, 0, 1, 2, 5, 20, 63, 64, 130, 254]) {
    const Nsigned = 4 * dP + (aR - a);
    // reference
    const fall = dP < 0 || (dP === 0 && da < 0);
    const N = Math.abs(Nsigned), T = 4 * dx;
    const E0 = fall ? T - 1 - a * dx : a * dx;
    const ref = []; for (let i = 1; i < dx; i++) { const q = Math.floor((E0 + N * i) / T); ref.push(fall ? -q : q); }
    // asm
    const D = Math.abs(dP), e = fall ? -da : da;
    const n = D - (e < 0 ? 1 : 0), f = e & 3;
    const m = fall ? 4 - a : a, dxr = dx & 3, dxq = dx >> 2;
    const t = m * dxr, u = fall ? t + 3 : t;
    const s = u & 3; let err = (u >> 2) + m * dxq - (fall ? 1 : 0);
    const r = (dx - 2) & 3, mask = PAT(r, s, f);
    const imm = [0, 1, 2, 3].map(k => n + ((mask >> k) & 1));
    const got = []; let y = 0, k = 4 - r - 1; // slot index 0..3 of first column: k0 = 4 - r (1-based) -> 0-based 3 - r
    for (let i = 1; i < dx; i++) { err += imm[k]; while (err >= dx) { err -= dx; y++; } got.push(fall ? -y : y); k = (k + 1) & 3; }
    tot++; if (got.join() !== ref.join()) { bad++; first ??= { dx, a, da, dP, n, f, s, r }; }
  }
}
console.log('cases', tot, 'differ', bad, first ?? '');
