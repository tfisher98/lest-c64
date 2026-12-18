// patchG: HFRAC=3 again, in bytes. The table index is y to an eighth (ix = 8 (y mod 32) + m) -- the 1.25 into z lives in the table --,
// k comes out as whole steps + a quarter (U = T - cofN, kI = KB + (U >> 2), kq = U & 3), and the exp back end is HFRAC=2's
// (E4 + 2 - DI * kq / 4 through one small table), all of it 8-bit.
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b, neu) => { const i = t.indexOf(a), j = t.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('markers: ' + a.slice(0, 50) + ' .. ' + b.slice(0, 50)); t = t.slice(0, i) + neu + t.slice(j); };
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };

// ---- the builder ----
cut('// ---- HFRAC=3 (2026-12-18)', 'if (HFRAC && !HFLIN) {', String.raw`// ---- HFRAC=3 (2026-12-18): the lookup as a linear part and adjustments (build/hlin.mjs and hlinD-tail.mjs are the model) ----
// y is the row (the piecewise-linear log, 32 rows an octave) and the fold keeps the three bits below it, so  ix = 8 (y mod 32) + m
// is y to an eighth, the position in its octave in 256 steps: the same curve in every octave. z = 1.25 y is the log in the table's
// steps (S = 40 an octave), so the 1.25 is IN the table:  T[ix] = quarters of k for that position, + adj (the log's own curve)
// over the straight line. k = (160 octave + a + T[ix] - cofN[c]) / 4. Everything is whole steps and a quarter:
//   U = T - cofN   (the table's T carries +44, so it never goes below 0),  kI = KB[y] + (U >> 2),  kq = U & 3
// and then HFRAC=2's back end on k's whole step and quarter: V = E4[kI] + 2 - round(DI[kI] * kq / 4), through hDq4.
// The first cell (rows 0-31, the d < 1 cell) has its own table, indexed by remL itself.
const hfLinBuild = shift => {
  const S = 40, cofN = hCos.map(v => Math.round(4 * S * Math.log2(1 / v)));
  const A4 = 85;                                   // a = 21.25 steps: 4 * (S * (5 - H_SAT) - 40), whole steps in KB, the quarter in T
  const th = ix => { const u = (ix + .5) / 256; return 160 * u + 160 * (Math.log2(1 + u) - u); };
  const TH = [...Array(256)].map((_, ix) => Math.round(th(ix) + shift) + (A4 & 3) + 44);
  const TL = [...Array(256)].map((_, lo) => Math.max(41, Math.min(255, Math.round(4 * S * (Math.log2((lo + .5) / 8) - H_SAT)))));
  const KB = [...Array(HROWS)].map((_, y) => y < 32 ? 0 : 40 * (y >> 5) + (A4 >> 2) - 11);
  const ixb = [...Array(24)].map((_, H) => (HZBASE[H] & 31) << 3);
  const E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.min(254, 254 * 2 ** (-k / S))));
  const DI = E4.map((v, k) => v - (E4[k + 1] ?? v));
  const NDI = Math.max(...DI) + 1;
  const dq = [...Array(NDI * 4)].map((_, i) => 18 - Math.round((i >> 2) * (i & 3) / 4));
  const eHi = E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo = E4.slice(0, 256).map(v => v & 3), di4 = DI.slice(0, 256).map(d => 4 * d);
  return { S, cofN, TH, TL, KB, ixb, eHi, eLo, di4, dq,
    // what castRay does, for a distance and a column: { px, a } = colH, colHF
    look: (d, c) => {
      const H = d >> 8, Lo = d & 255, sh = HZSHIFT(H), mT3 = Lo >> (sh - 3), y = HZBASE[H] | (mT3 >> 3), ix = mT3 | ixb[H];
      const U = (y < 32 ? TL[ix] : TH[ix]) - cofN[c];
      if (U < 0) return { err: 'U ' + U };
      const kI = KB[y] + (U >> 2); if (kI > 255) return { err: 'kI ' + kI };
      const A = eLo[kI] + dq[di4[kI] | (U & 3)]; return { kI, px: eHi[kI] + (A >> 2), a: A & 3 };
    } };
};
// the table's shift (a sub-quarter nudge) set so the SIGNED height error is zero, log-uniform over h 6..100 as the sweep measured it
const hfLinSigned = L => { let s = 0, n = 0;
  for (let c = 0; c < NLOG; c += 2) for (let u = 0; u < 400; u++) { const hh = 6 * (100 / 6) ** (u / 399), d = Math.round(2816 * 8 / (hh * hCos[c]));
    if (d < 256 || d >= 24 * 256) continue; const r = L.look(d, c); if (r.err) continue;
    s += (4 * r.px + r.a - 2) / 4 - 2816 * 8 / (d * hCos[c]); n++; }
  return s / n; };
let HL, HF = null, HFL = null;
for (let S = 60; ; S -= 0.05) { HL = hBuild(S); if (HL.top <= 255 && (!HFRAC || HFLIN || hfBuild(S).top <= 255)) break; }
if (HFLIN) {
  if (!HZ5) throw new Error('HFRAC needs HZ5 (the fold is five zones)');
  let best = null;
  for (let sh = -1.5; sh <= 1.01; sh += 0.05) { const L = hfLinBuild(sh), e = Math.abs(hfLinSigned(L)); if (!best || e < best.e) best = { e, sh, L }; }
  HFL = best.L;
  let worst = 0, sum = 0, sg = 0, n = 0;
  for (let d = 1; d < 24 * 256; d++) {
    for (let c = 0; c < NLOG; c++) {
      const r = HFL.look(d, c), ex = 2816 * 8 / (d * hCos[c]);
      if (r.err) { if (ex > 100) continue; throw new Error('HFRAC=3: ' + r.err + ' at d ' + d + ', column ' + c + ' -- off the tables'); }
      if (ex > 100 || ex < 6) continue;      // past the screen, or too small to see
      const got = (4 * r.px + r.a - 2) / 4, e = got - ex; sum += Math.abs(e); sg += e; n++; worst = Math.max(worst, Math.abs(e));
    }
  }
  console.log('HFRAC=3: table shift ' + best.sh.toFixed(2) + ', worst ' + worst.toFixed(2) + 'px / mean |err| ' + (sum / n).toFixed(3) + ' signed ' + (sg / n).toFixed(3) + ' vs exact (h 6..100)');
}
`);

// ---- the fold: ix ----
rep("hf0:    sta mT3                 ; remL >> (s - 3): m is its low three bits\n        lsr\n",
    "hf0:    sta mT3                 ; remL >> (s - 3): m is its low three bits\n${HFLIN ? `        ora hlIxBT,x            ; + the zone's bits of y above the kept ones: ix = 8 (y mod 32) + m\n        sta hfF\n        lda mT3\n` : ''}        lsr\n");

// ---- the lookup ----
cut("${HFLIN ? `hzLg:", "` : `hzLg:   lda hLogT,x", String.raw`${HFLIN ? ` + '`' + String.raw`hzLg:   lda hLogT,x             ; the row's log distance, parked for pivOne
        sta rcpT,y
        ; ---- HFRAC=3 (see hfLinBuild): k in whole steps and a quarter, all in bytes ----
        ldy hfF                 ; ix: y to an eighth, in its octave
        cpx #32
        bcs hlLt
        lda hlTL,y              ; rows 0-31: k in quarters
        bcc hlCs                ; always
hlLt:   lda hlTH,y              ; the octave's curve in quarters of k, + a + 44
hlCs:   ldy col
        sec
        sbc hlCofNT,y           ; - the column's cos: U, 0 or more
        sta hfA
        lsr
        lsr
        clc
        adc hlKBT,x             ; + the row's whole steps: kI
        tax
        lda hfA
        and #$03                ; kq
        ora hlDI4T,x            ; + 4 * (E4[kI] - E4[kI+1]): the table row
        tay
        lda hLoT,x
        clc
        adc hlDqT,y             ; the quarter pixels, 3..21: rounded (+2) and biased
        ldy col
        sta hfF
        and #$03
        sta colHF,y             ; the quarter pixel below colH
        lda hfF
        lsr
        lsr
        clc
        adc hHiT,x
        sta colH,y
        rts
` + String.raw`` );

// ---- tables ----
cut("${HFLIN ? `hlRmT:", "` : ''}${HFRAC && !HFLIN ? `hLogKT:", String.raw`${HFLIN ? ` + '`' + String.raw`hlIxBT: ${chunk(HFL.ixb, 32).trim()}
hlKBT:  ${chunk(HFL.KB, 32).trim()}
hlTL:   ${chunk(HFL.TL, 32).trim()}
hlTH:   ${chunk(HFL.TH, 32).trim()}
hHiT:   ${chunk(HFL.eHi, 32).trim()}
hLoT:   ${chunk(HFL.eLo, 32).trim()}
hlDI4T: ${chunk(HFL.di4, 32).trim()}
hlDqT:  ${chunk(HFL.dq, 32).trim()}
`);
cut("    ...(HFLIN ? { hlRmT:", "    ...(HFRAC && !HFLIN ? { hLogKT: 256,",
    "    ...(HFLIN ? { hlIxBT: { within: 24 }, hlKBT: { within: HROWS }, hlTL: 256, hlTH: 256, hHiT: 256, hLoT: 256, hlDI4T: 256, hlDqT: { within: HFL.dq.length }, hlCofNT: { within: NLOG } } : {}),\n");
rep("if (HFRAC && c === 'tay') continue;", "if (HFRAC && (c === 'tay' || c === 'ldy hfF')) continue;");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
