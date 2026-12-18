// patchJ: tightening for both HFRAC builds: hCofT (read only by the old lookup) is not emitted; Stage C's cos column is one table in eighths
// (at most 88, so fy + m + cof8 <= 102 never carries) instead of a whole-steps table and an eighths one; tay/tya instead of a store and reload.
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };

rep("hCofT:  !byte ${HL.cof.join(',')}\n", "${HFRAC ? '' : `hCofT:  !byte ${HL.cof.join(',')}\n`}");
// ---- Stage C ----
rep("  return { S, kI: LF.map(v => v >> 3), fy: LF.map(v => v & 7), cI: cof8.map(v => v >> 3), cF: cof8.map(v => v & 7),",
    "  return { S, kI: LF.map(v => v >> 3), fy: LF.map(v => v & 7), cof8,");
rep("const hfLook = (HF, y, m, c) => { const f = HF.fy[y] + m + HF.cF[c], q = f & 7, k = HF.kI[y] + HF.cI[c] + (f >> 3);",
    "const hfLook = (HF, y, m, c) => { const f = HF.fy[y] + m + HF.cof8[c], q = f & 7, k = HF.kI[y] + (f >> 3);");
rep("${HFRAC && !HFLIN ? `hCofIT: !byte ${HF.cI.join(',')}\nhCofFT: !byte ${HF.cF.join(',')}\n` : ''}",
    "${HFRAC && !HFLIN ? `hCofT8: !byte ${HF.cof8.join(',')}\n` : ''}");
rep("hCofIT: { within: NLOG }, hCofFT: { within: NLOG } }", "hCofT8: { within: NLOG } }");
rep(`        adc hLfyT,x             ; + the row's eighths
        adc hCofFT,y            ; + the column's: at most 21, so no carry
        sta hfF
        lsr
        lsr
        lsr                     ; the whole steps those carry
        clc
        adc hLogKT,x
        adc hCofIT,y
        tax                     ; X = k
        lda hfF
        and #$07                ; q`,
`        adc hLfyT,x             ; + the row's eighths
        adc hCofT8,y            ; + the column's, in eighths: at most 7 + 7 + 88, so no carry
        tay                     ; (Y is free until the stores: col is read again then)
        lsr
        lsr
        lsr                     ; the whole steps those carry
        clc
        adc hLogKT,x
        tax                     ; X = k
        tya
        and #$07                ; q`);
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
