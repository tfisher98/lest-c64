// patchI: HFRAC=3's back end as ONE table: the (E4 low bits, DI) pairs along the exp curve are few (60), so each kI names its row of four
// finished A values (A = E4 & 3 + 18 - round(DI * kq / 4)): no hLoT, no add, no dq table.
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };
const cut = (a, b, neu) => { const i = t.indexOf(a), j = t.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('markers: ' + a.slice(0, 50) + ' .. ' + b.slice(0, 50)); t = t.slice(0, i) + neu + t.slice(j); };

// ---- the builder ----
cut("  const DI = E4.map((v, k) => v - (E4[k + 1] ?? v));\n  const NDI = Math.max(...DI) + 1;\n  const dq = [...Array(NDI * 4)]",
    "  const eHi = E4.slice(0, 256)", "  const DI = E4.map((v, k) => v - (E4[k + 1] ?? v));\n  const rowOf = k => [0, 1, 2, 3].map(q => (E4[k] & 3) + 18 - Math.round(DI[k] * q / 4)).join(',');\n  const rows = [...new Set([...Array(256)].map((_, k) => rowOf(k)))];   // the distinct rows of A: 60 along the curve\n  if (rows.length > 64) throw new Error('HFRAC=3: ' + rows.length + ' rows of A, more than a page of four');\n  const pt = [...Array(256)].map((_, k) => 4 * rows.indexOf(rowOf(k))), at = rows.flatMap(r => r.split(',').map(Number));\n  //");
rep("  const eHi = E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo = E4.slice(0, 256).map(v => v & 3), di4 = DI.slice(0, 256).map(d => 4 * d);\n  return { S, cofN, T, KB, ixb, eHi, eLo, di4, dq,",
    "  const eHi = E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4));\n  return { S, cofN, T, KB, ixb, eHi, pt, at,");
rep("const A = eLo[kI] + dq[di4[kI] | (U & 3)]; return", "const A = at[pt[kI] | (U & 3)]; return");

// ---- the asm ----
rep("        ora hlDI4T,x            ; + 4 * (E4[kI] - E4[kI+1]): the table row\n        tay\n        lda hLoT,x\n        clc\n        adc hlDqT,y             ; the quarter pixels, 3..21: rounded (+2) and biased\n",
    "        ora hlPT,x              ; + 4 * kI's row of A\n        tay\n        lda hlAT,y              ; the quarter pixels, 3..21: rounded (+2) and biased\n");

// ---- tables ----
rep("hLoT:   ${chunk(HFL.eLo, 32).trim()}\nhlDI4T: ${chunk(HFL.di4, 32).trim()}\nhlDqT:  ${chunk(HFL.dq, 32).trim()}\n",
    "hlPT:   ${chunk(HFL.pt, 32).trim()}\nhlAT:   ${chunk(HFL.at, 32).trim()}\n");
rep("hHiT: 256, hLoT: 256, hlDI4T: 256, hlDqT: { within: HFL.dq.length },", "hHiT: 256, hlPT: 256, hlAT: { within: HFL.at.length },");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
