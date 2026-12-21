// patchHFX: HFRAC=4, the EXACT FOLD height lookup, on top of patchVP's source (run after it). build/hxtest.mjs holds its model.
// v2: castRay no longer works out the row or reads hLogT for the pivot: it parks the lookup's own k (cos included), and the pivot takes the
//     column's cos out again (hCos8S) once per boundary, in the S = 32 units the lookup works in (its own pvN, hExpT and PVK).
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const BT = '`';
const rep = (a, b) => { a = a.replace(/§/g, BT); b = b.replace(/§/g, BT); const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 90)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 90)); t = t.slice(0, i) + b + t.slice(i + a.length); };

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
//   K8 = 256 e + T8[ix] + cosC[c] + Cst     eighths of a step, 32 steps an octave: an octave is exactly a byte (T8 = 256 log2(1 + u), u = (ix + .3) / 256)
//   cosC = cosMax - 256 log2(1 / cos c): the column's cos, offset to be >= 0 (the 9th bit of T8 + cosC is the carry: ror brings it in)
//   k = base + (G >> 3), q = G & 7, G = T8 + cosC; base = (256 e + Cst) / 8 = 32 e - 192, by zone (hxOctT) -- there is no row any more
// then HFRAC=2's back end (E4[k], DI[k] and the dq table). The first cell (remH 0, d < 256) is two octaves: remL >= 128 is octave 7 (ix = 2 (remL - 128)),
// 64..127 octave 6 (ix = 4 (remL - 64)), below that saturated (ix = 0, base 0). (T8 takes the position at .3 of its bin and the exp's origin is half an
// eighth over: the pair that minimises the mean |error| at zero bias, build/_scan.mjs.)
// castRay parks k (cos in it) for the pivot, which takes the cos out again where it picks a boundary's nearer side (hCos8S = cos8 / 8).
const hfxBuild = () => {
  const S = 32, cosMax = Math.max(...hCos.map(v => Math.round(256 * Math.log2(1 / v))));
  const cos8 = hCos.map(v => Math.round(256 * Math.log2(1 / v)));
  const cosC = cos8.map(v => cosMax - v);
  const T8 = [...Array(256)].map((_, i) => Math.min(255, Math.round(256 * Math.log2(1 + (i + .3) / 256))));
  const Cst = -1536;                                   // K8 >= 0 down to d = 64 (octave 6) at the smallest cos
  const oct = [...Array(24)].map((_, H) => H < 1 ? 0 : 32 * (H < 2 ? 8 : H < 4 ? 9 : H < 8 ? 10 : H < 16 ? 11 : 12) - 192);
  const ixb = [...Array(24)].map((_, H) => H < 2 ? 0 : H < 4 ? (H & 1) << 7 : H < 8 ? (H & 3) << 6 : H < 16 ? (H & 7) << 5 : (H & 15) << 4);
  const E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.max(1, Math.min(254, 22528 * 2 ** (-(8 * k - cosMax - Cst - 0.5) / 256)))));
  const dI = [...Array(256)].map((_, k) => E4[k] - E4[k + 1]);
  const NDI = Math.max(...dI) + 1;
  const dq = [...Array(NDI * 8)].map((_, i) => Math.max(0, 18 - Math.round((i >> 3) * (i & 7) / 8)));
  return { S, kI: [], fy: T8, cof8: cosC, cos8S: cos8.map(v => Math.round(v / 8)), oct, ixb, cosMax, Cst, eHi: E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo: E4.slice(0, 256).map(v => v & 3), dI8: dI.map(d => d * 8), dq };
};
// what castRay does, for a distance and a column: { px, a, k } = colH, colHF, and the k it parks
const hfxLook = (X, d, c) => {
  const H = d >> 8, Lo = d & 255; let base, ix;
  if (H === 0) { if (Lo >= 128) { base = 32; ix = (Lo << 1) & 255; } else { base = 0; ix = Lo >= 64 ? (Lo << 2) & 255 : 0; } }
  else { ix = (Lo >> (HZSHIFT(H) - 3)) | X.ixb[H]; base = X.oct[H]; }
  const G = X.fy[ix] + X.cof8[c], k = base + (G >> 3), q = G & 7;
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

// ---- the pivot's log domain, in the lookup's own units (S = 32) ----
rep("const pvN = [...Array(PVN_LEN)]", "let pvN = [...Array(PVN_LEN)]");
rep("const PV1LO = Math.round(", "let PV1LO = Math.round(");
rep("const PVK = Math.round(PVOFF + HL.S * (Math.log2(2816) - H_LC - Math.log2(4 * RCPK * 32 / 65536) - 16));",
String.raw`let PVK = Math.round(PVOFF + HL.S * (Math.log2(2816) - H_LC - Math.log2(4 * RCPK * 32 / 65536) - 16));
let PVEXP = HL.exp;
if (HFX) {
  // HFRAC=4: pivOne's k = L + N[|sin|] + N[2R] + PVK, 4u = exp[k], with L the lookup's own k with the column's cos taken out again (castRay parks k).
  // The units are the lookup's (S = 32 an octave), so N, exp and PVK are regenerated here; the measure is the build's own RCPY guard, on the same
  // (distance, column, sin, 2R) points as the row-log form it replaces (HL.log[y]), which is printed beside it.
  const PS = 32, pts = [];
  for (let d = 400; d < 24 * 256; d += 31) for (let c = 0; c < NLOG; c += 9) for (const s of [12, 30, 60, 100, 128]) for (const r2 of [8, 30, 70, 120, 178]) {
    const ex = RCPK * 256 / d * s * r2 / 65536; if (ex >= 1.5 && ex <= 60) pts.push([d, c, s, r2, ex]);
  }
  const stat = (kOf, N, K, EXP) => { let bad = 0, rel = 0; for (const [d, c, s, r2, ex] of pts) { const k = kOf(d, c) + N[s] + N[r2] + K, u = k < 0 ? 64 : k > 255 ? 0 : (EXP[k] + 2) >> 2, e = Math.abs(u - ex); rel += e / ex; if (e > 0.06 * ex + 1) bad++; } return { bad, rel: rel / pts.length }; };
  const old = stat((d, c) => { const H = d >> 8, Lo = d & 255; return HL.log[HZBASE[H] | (Lo >> HZSHIFT(H))]; }, pvN, PVK, HL.exp);
  const N2 = [...Array(PVN_LEN)].map((_, x) => x === 0 ? 255 : Math.max(0, Math.min(255, Math.round(PS * (8 - Math.log2(x))))));
  const pe = k => Math.max(1, Math.min(254, Math.round(4 * 2 ** ((255 - k) / PS))));   // 4u: 4 at k = 255, as hExpT always had it (PV1LO and the pivot's k >= 256 cases read that)
  const EXP2 = [...Array(256)].map((_, k) => pe(k));
  const C1 = Math.log2(RCPK / 64) + 16 + (HF.cosMax + HF.Cst) / 256, K0 = Math.round(2 * PS + 255 - PS * C1);
  let best = null;
  for (let K = K0 - 6; K <= K0 + 6; K++) { const r = stat((d, c) => hfxLook(HF, d, c).k + HF.cos8S[c], N2, K, EXP2); if (!best || r.rel < best.r.rel) best = { K, r }; }
  pvN = N2; PVEXP = EXP2; PVK = best.K; PV1LO = Math.round(PS * Math.log2(PVEXP[255] / 2));
  console.log('HFRAC=4 pivot: u from the parked k: ' + best.r.bad + ' of ' + pts.length + ' off by more than 6% + 1, mean |error| ' + (100 * best.r.rel).toFixed(2) + '% of u (PVK ' + PVK + ');  the row log it replaces: ' + old.bad + ', ' + (100 * old.rel).toFixed(2) + '%');
  if (best.r.bad > pts.length * 0.02) throw new Error('HFRAC=4: the pivot log is off (constants?)');
}`);
rep("if (RCPY) {\n  let worst = 0, bad = 0, n = 0;", "if (RCPY && !HFX) {\n  let worst = 0, bad = 0, n = 0;");
rep("const RCPY = PIVOT && SEAMLOG && process.env.RCPY !== '0';   // see the log-domain hint term near hBuild", "const RCPY = PIVOT && SEAMLOG && process.env.RCPY !== '0';   // see the log-domain hint term near hBuild\nif (HFX && !RCPY) throw new Error('HFRAC=4 needs RCPY (the pivot reads what castRay parks)');");

// ---- the tables in the image ----
rep("hExpT:  ${chunk(HL.exp, 32).trim()}\nhLogT:  ${chunk(HL.log, 32).trim()}\n${HFLIN ? §hlIxBT:",
    "hExpT:  ${chunk(PVEXP, 32).trim()}\n${HFX ? '' : §hLogT:  ${chunk(HL.log, 32).trim()}\n§}${HFX ? §hxIxBT: ${chunk(HF.ixb, 32).trim()}\nhxOctT: ${chunk(HF.oct, 32).trim()}\n§ : ''}${HFLIN ? §hlIxBT:");
rep("hLogKT: ${chunk(HF.kI, 32).trim()}\nhLfyT:", "${HFX ? '' : §hLogKT: ${chunk(HF.kI, 32).trim()}\n§}hLfyT:");
rep("hCofT8: !byte ${HF.cof8.join(',')}\n§ : ''}", "hCofT8: !byte ${HF.cof8.join(',')}\n§ : ''}${HFX ? §hCos8S: !byte ${HF.cos8S.join(',')}\n§ : ''}");
rep("hExpT: 256, hLogT: 256, hCofT: { within: NLOG },", "hExpT: 256, ...(HFX ? {} : { hLogT: 256 }), hCofT: { within: NLOG },");
rep("...(HFRAC && !HFLIN ? { hLogKT: 256,", "...(HFX ? { hxIxBT: { within: 24 }, hxOctT: { within: 24 }, hCos8S: { within: NLOG } } : {}),\n    ...(HFRAC && !HFLIN ? { ...(HFX ? {} : { hLogKT: 256 }),");

// ---- castRay ----
rep("asm = asm.replace(" + String.raw`/^;@@(HFHZ|OLDHZ)-BEGIN\n([\s\S]*?)^;@@\1-END\n/gm, (_, nm, body) => (nm === 'HFHZ') === HFRAC ? body : '');`,
    "asm = asm.replace(" + String.raw`/^;@@(HFHZ|OLDHZ|HFXHZ)-BEGIN\n([\s\S]*?)^;@@\1-END\n/gm, (_, nm, body) => (nm === 'HFXHZ' ? HFX : nm === 'HFHZ' ? HFRAC && !HFX : !HFRAC) ? body : '');`);
rep("§};@@HFHZ-END\n;@@OLDHZ-BEGIN\n", "§};@@HFHZ-END\n" + String.raw`;@@HFXHZ-BEGIN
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
        lda hxOctT,x            ; the zone's octave: its base k, in steps
        sta hfB
hzLg:   ldy hfF                 ; ix
        lda hLfyT,y             ; T8: 256 log2(1 + u), the log of the position in the octave, in eighths of a step
        ldy col
        clc
        adc hCofT8,y            ; + the column's cos, offset to >= 0: G, its 9th bit in the carry
        sta hfF
        ror
        lsr
        lsr                     ; G >> 3: the whole steps
        clc
        adc hfB                 ; k
        sta rcpT,y              ; parked for pivOne (cos in it: the pivot takes it out, once a boundary)
        tax
        lda hfF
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
hfFc:   cmp #$80                ; the first cell: remL
        bcc hfFd
        asl                     ; remL >= 128: octave 7, ix = 2 (remL - 128)
        ldx #$20                ; its base, 32 steps
hfFe:   sta hfF
        stx hfB
        jmp hzLg
hfFd:   cmp #$40
        bcc hfFs
        asl
        asl                     ; remL 64-127: octave 6, ix = 4 (remL - 64), base 0
        ldx #$00
        beq hfFe                ; always
hfFs:   lda #$00                ; remL < 64: saturated
        tax
        beq hfFe                ; always
;@@HFXHZ-END
;@@OLDHZ-BEGIN
`);

// ---- the pivot takes the cos out of the parked k ----
rep("        lda rcpT+1,y            ; right is nearer -> spanR\n§ : §", "${HFX ? §        iny                     ; right is nearer -> spanR (Y = its column)\n        lda rcpT,y\n§ : §        lda rcpT+1,y            ; right is nearer -> spanR\n§}§ : §");
rep("}pvRcS:  sta pvRcp,x\n", "}pvRcS:${HFX ? §\n        clc\n        adc hCos8S,y            ; HFRAC=4: + cos8 / 8: the column's cos taken out of the parked k, the distance's own log\n§ : ''}        sta pvRcp,x\n");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok HFX v2');
