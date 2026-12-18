// patchG2: HFRAC=3 again, in bytes (the texts are in build/g-build.txt, g-look.txt, g-tabs.txt). The table index is y to an eighth
// (ix = 8 (y mod 32) + m) -- the 1.25 into z lives in the table --, k comes out as whole steps + a quarter, and the exp back end is
// HFRAC=2's through one small table.
import fs from 'fs';
const F = 'src/build-iray.mjs';
const rd = f => fs.readFileSync('build/' + f, 'utf8').replace(/\r\n/g, '\n');
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b, neu) => { const i = t.indexOf(a), j = t.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('markers: ' + a.slice(0, 50) + ' .. ' + b.slice(0, 50)); t = t.slice(0, i) + neu + t.slice(j); };
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };

cut('// ---- HFRAC=3 (2026-12-18)', 'if (HFRAC && !HFLIN) {', rd('g-build.txt'));
rep("hf0:    sta mT3                 ; remL >> (s - 3): m is its low three bits\n        lsr\n",
    "hf0:    sta mT3                 ; remL >> (s - 3): m is its low three bits\n${HFLIN ? `        ora hlIxBT,x            ; + the zone's bits of y above the kept ones: ix = 8 (y mod 32) + m\n        sta hfF\n        lda mT3\n` : ''}        lsr\n");
cut("${HFLIN ? `hzLg:", "` : `hzLg:   lda hLogT,x", rd('g-look.txt'));
cut("${HFLIN ? `hlRmT:", "` : ''}${HFRAC && !HFLIN ? `hLogKT:", rd('g-tabs.txt'));
cut("    ...(HFLIN ? { hlRmT:", "    ...(HFRAC && !HFLIN ? { hLogKT: 256,",
    "    ...(HFLIN ? { hlIxBT: { within: 24 }, hlKBT: { within: HROWS }, hlTL: 256, hlTH: 256, hHiT: 256, hLoT: 256, hlDI4T: 256, hlDqT: { within: HFL.dq.length }, hlCofNT: { within: NLOG } } : {}),\n");
rep("if (HFRAC && c === 'tay') continue;", "if (HFRAC && (c === 'tay' || c === 'ldy hfF')) continue;");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
