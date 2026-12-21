// patchHFX: HFRAC=4, the EXACT FOLD height lookup, on top of patchVP's source (run after it). build/hlooks.mjs (lookH2) is the model.
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 90)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 90)); t = t.slice(0, i) + b + t.slice(i + a.length); };

// ---- the flags ----
rep("const HFRAC = ['1', '2', '3'].includes(process.env.HFRAC);", "const HFRAC = ['1', '2', '3', '4'].includes(process.env.HFRAC);\nconst HFX = process.env.HFRAC === '4';             // 4: the exact fold (hfxBuild): the octave position to a byte, the log from a table of it, HFRAC=2's exp back end");
rep("const HFSPAN = process.env.HFRAC === '2' || HFLIN;", "const HFSPAN = process.env.HFRAC === '2' || HFLIN || HFX;");
rep("(process.env.HFRAC === '2' || process.env.HFRAC === '3') && process.env.HFPC === '1'", "(process.env.HFRAC === '2' || process.env.HFRAC === '3' || process.env.HFRAC === '4') && process.env.HFPC === '1'");
rep("(!HFRAC || HFLIN || hfBuild(S).top <= 255)", "(!HFRAC || HFLIN || HFX || hfBuild(S).top <= 255)");

// ---- the tables ----
rep("let HL, HF = null, HFL = null;\n", String.raw`// ---- HFRAC=4 (2026-12-21): the exact fold ----
// HFRAC=2's row y and the three bits m below it: K = LF[y] + m + cof8[c], m weighing one eighth where the log's own slope across a row is
// 0.9..1.8 of them -- that, not the exp table, is most of the error (build/hlooks.mjs: exact fold 7766 returns, as built 9412, perfect 7386).
// Here the distance's position in its octave is a byte, ix = the zone's bits | remL >> (s - 3) (the same shifts), and the log comes from a table:
//   K8 = 256 e + T8[ix] + cosC[c] + Cst     eighths of a step, 32 steps an octave: an octave is exactly a byte (T8 = 256 log2(1 + u), u = (ix + .5) / 256)
//   cosC = cosMax - 256 log2(1 / cos c): the column's cos, offset to be >= 0 (the 9th bit of T8 + cosC is the carry: ror brings it in)
//   k = KB[y] + (G >> 3), q = G & 7, G = T8 + cosC; KB[y] = (256 e(y) + Cst) / 8 -- the row only says which octave
// (T8 takes the position at .3 of its bin and the exp's origin is half an eighth over: the pair that minimises the mean |error| at zero bias, build/_scan.mjs)
// then HFRAC=2's back end (E4[k], DI[k] and the dq table). The first cell (remH 0, d < 256) is two octaves: remL >= 128 is octave 7 (ix = 2 (remL - 128)),
// 64..127 octave 6 (ix = 4 (remL - 64)), below that saturated (ix = 0). Rows are HFRAC=2's, so hLogT and the pivot are unchanged.
const hfxBuild = () => {
  const S = 32, cosMax = Math.max(...hCos.map(v => Math.round(256 * Math.log2(1 / v))));
  const cosC = hCos.map(v => cosMax - Math.round(256 * Math.log2(1 / v)));
  const T8 = [...Array(256)].map((_, i) => Math.min(255, Math.round(256 * Math.log2(1 + (i + .3) / 256))));
  const Cst = -1536;                                   // K8 >= 0 down to d = 64 (octave 6) at the smallest cos
  const eOf = y => y < 16 ? 6 : y < 32 ? 7 : 8 + ((y - 32) >> 5);
  const KB = [...Array(HROWS)].map((_, y) => (256 * eOf(y) + Cst) / 8);
  const ixb = [...Array(24)].map((_, H) => H < 2 ? 0 : H < 4 ? (H & 1) << 7 : H < 8 ? (H & 3) << 6 : H < 16 ? (H & 7) << 5 : (H & 15) << 4);
  const E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.max(1, Math.min(254, 22528 * 2 ** (-(8 * k - cosMax - Cst - 0.5) / 256)))));
  const dI = [...Array(256)].map((_, k) => E4[k] - E4[k + 1]);
  const NDI = Math.max(...dI) + 1;
  const dq = [...Array(NDI * 8)].map((_, i) => Math.max(0, 18 - Math.round((i >> 3) * (i & 7) / 8)));
  return { S, kI: KB, fy: T8, cof8: cosC, ixb, eHi: E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo: E4.slice(0, 256).map(v => v & 3), dI8: dI.map(d => d * 8), dq };
};
// what castRay does, for a distance and a column: { px, a, k } = colH, colHF
const hfxLook = (X, d, c) => {
  const H = d >> 8, Lo = d & 255; let y, ix;
  if (H === 0) { y = Lo >> 3; ix = Lo >= 128 ? (Lo << 1) & 255 : Lo >= 64 ? (Lo << 2) & 255 : 0; }
  else { const a = Lo >> (HZSHIFT(H) - 3); ix = a | X.ixb[H]; y = HZBASE[H] | (a >> 3); }
  const G = X.fy[ix] + X.cof8[c], k = X.kI[y] + (G >> 3), q = G & 7;
  const A = X.eLo[k] + X.dq[X.dI8[k] + q]; return { k, px: X.eHi[k] + (A >> 2), a: A & 3 };
};
let HL, HF = null, HFL = null;
`);
rep("if (HFRAC && !HFLIN) {\n  if (!HZ5) throw new Error('HFRAC needs HZ5 (the fold is five zones)');\n  HF = hfBuild(HL.S);",
String.raw`if (HFX) {
  if (!HZ5) throw new Error('HFRAC needs HZ5 (the fold is five zones)');
  HF = hfxBuild();
  let worst = 0, sum = 0, n = 0;
  for (let d = 1; d < 24 * 256; d++) for (let c = 0; c < NLOG; c++) {
    const r = hfxLook(HF, d, c), ex = 2816 * 8 / (d * hCos[c]);
    if (r.k > 255) throw new Error('HFRAC=4: k = ' + r.k + ' at d ' + d + ', column ' + c + ' -- past its page');
    const e = Math.abs(Math.min(100, (4 * r.px + r.a - 2) / 4) - Math.min(100, ex)); sum += e; n++; worst = Math.max(worst, e);
  }
  console.log('HFRAC=4: exact fold, ' + HF.dq.length + ' dq, worst ' + worst.toFixed(2) + 'px / mean ' + (sum / n).toFixed(3) + 'px vs exact (capped at 100)');
}
if (HFRAC && !HFLIN && !HFX) {
  if (!HZ5) throw new Error('HFRAC needs HZ5 (the fold is five zones)');
  HF = hfBuild(HL.S);`);

// ---- the tables in the image ----
rep("hLogT:  ${chunk(HL.log, 32).trim()}\n${HFLIN ? `hlIxBT:", "hLogT:  ${chunk(HL.log, 32).trim()}\n${HFX ? `hxIxBT: ${chunk(HF.ixb, 32).trim()}\n` : ''}${HFLIN ? `hlIxBT:");
rep("...(HFRAC && !HFLIN ? { hLogKT: 256,", "...(HFX ? { hxIxBT: { within: 24 } } : {}),\n    ...(HFRAC && !HFLIN ? { hLogKT: 256,");

// ---- castRay ----
rep("asm = asm.replace(" + String.raw`/^;@@(HFHZ|OLDHZ)-BEGIN\n([\s\S]*?)^;@@\1-END\n/gm, (_, nm, body) => (nm === 'HFHZ') === HFRAC ? body : '');`,
    "asm = asm.replace(" + String.raw`/^;@@(HFHZ|OLDHZ|HFXHZ)-BEGIN\n([\s\S]*?)^;@@\1-END\n/gm, (_, nm, body) => (nm === 'HFXHZ' ? HFX : nm === 'HFHZ' ? HFRAC && !HFX : !HFRAC) ? body : '');`);
rep("`};@@HFHZ-END\n;@@OLDHZ-BEGIN\n", "`};@@HFHZ-END\n" + String.raw`;@@HFXHZ-BEGIN
        ; ---- HFRAC=4 (see hfxBuild): the position in the octave as a byte: ix = the zone's bits | remL >> (s - 3) ----
        ldx remH
        lda remL
        cpx #1
        beq hf0                 ; remH 1: [1, 2) cells: the shift is 0
        bcc hfFc                ; remH 0: the first cell, below
        cpx #4
        bcc hf1                 ; remH 2-3: 1
        cpx #8
        bcc hf2                 ; remH 4-7: 2
        cpx #16
        bcc hf3                 ; remH 8-15: 3
        lsr                     ; remH 16-23: 4
hf3:    lsr
hf2:    lsr
hf1:    lsr
hf0:    ora hxIxBT,x            ; + the zone's bits above the kept ones: ix
        sta hfF
        lsr
        lsr
        lsr
        ora hzBaseT,x
        tax                     ; X = the row (HFRAC=2's, so hLogT and the pivot are as they were)
hzLg:   lda hLogT,x             ; the row's log distance, parked for pivOne
        sta rcpT,y
        ldy hfF                 ; ix
        lda hLfyT,y             ; T8: 256 log2(1 + u), the log of the position in the octave, in eighths of a step
        ldy col
        clc
        adc hCofT8,y            ; + the column's cos, offset to >= 0: G, its 9th bit in the carry
        tay                     ; Y = G (low byte)
        ror
        lsr
        lsr                     ; G >> 3: the whole steps
        clc
        adc hLogKT,x            ; + the row's octave base: k
        tax
        tya
        and #$07                ; q
        ora hDI8T,x             ; + 8 * (E4[k] - E4[k+1]): the table row
        tay
        lda hLoT,x
        clc
        adc hDqT,y              ; the quarter pixels: rounded (+2) and biased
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
hfFc:   sta mT3                 ; the first cell: remL; the row is remL >> 3 as ever
        lsr
        lsr
        lsr
        tax
        lda mT3
        asl                     ; remL >= 128: octave 7, ix = 2 (remL - 128) (C set)
        bcs hfFc2
        asl                     ; remL 64-127: octave 6, ix = 4 (remL - 64)
        cpx #8
        bcs hfFc2               ; row 8 up
        lda #$00                ; remL < 64 (rows 0-7): saturated
hfFc2:  sta hfF
        jmp hzLg
;@@HFXHZ-END
;@@OLDHZ-BEGIN
`);
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok HFX');
