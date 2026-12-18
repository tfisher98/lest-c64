// patchH: HFRAC=3 with the index in quarters of y, one T page (no first-cell branch), tay/tya for U
import fs from 'fs';
const F = 'src/build-iray.mjs';
const rd = f => fs.readFileSync('build/' + f, 'utf8').replace(/\r\n/g, '\n');
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b, neu) => { const i = t.indexOf(a), j = t.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('markers: ' + a.slice(0, 50) + ' .. ' + b.slice(0, 50)); t = t.slice(0, i) + neu + t.slice(j); };
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };

cut('const hfLinBuild = shift => {', 'const hfLinSigned = L =>', rd('g2-build.txt'));
rep('// y is the row (the piecewise-linear log, 32 rows an octave) and the fold keeps the three bits below it, so  ix = 8 (y mod 32) + m\n// is y to an eighth, the position in its octave in 256 steps',
    '// y is the row (the piecewise-linear log, 32 rows an octave) and the fold keeps the two bits below it, so  ix = 4 (y mod 32) + them\n// is y to a quarter, the position in its octave in 128 steps');
rep('// The first cell (rows 0-31, the d < 1 cell) has its own table, indexed by remL itself.',
    '// The first cell (rows 0-31, the d < 1 cell) has its own half of the table, indexed by remL >> 1; ix has bit 7 set from row 32 on.');
// the fold
const a0 = t.indexOf('        ldx remH\n        lda remL\n        cpx #2\n        bcc hf0');
const e0 = t.indexOf("hzLg:   lda hLogT,x             ; the row's log distance, parked for pivOne", a0);
const e1 = t.lastIndexOf('${HFLIN ? `', e0);
if (a0 < 0 || e1 < a0) throw new Error('fold markers');
const old = t.slice(a0, e1);
t = t.slice(0, a0) + '${HFLIN ? `' + rd('g2-fold.txt') + '` : `' + old + '`}' + t.slice(e1);
cut("${HFLIN ? `hzLg:", "` : `hzLg:   lda hLogT,x", rd('g2-look.txt'));
cut("${HFLIN ? `hlIxBT:", "` : ''}${HFRAC && !HFLIN ? `hLogKT:", rd('g2-tabs.txt'));
rep("hlTL: 256, hlTH: 256,", "hlT: 256,");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
