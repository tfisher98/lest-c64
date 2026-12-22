// patchE8: the 3-bit (eighth pixel) height, 8-slot span build, on top of the committed HFRAC=4 HFPC=1 source (run from the repo root).
//   node build/genVP8.mjs && node build/patchE8.mjs      then build with HFRAC=4 HFPC=1
// What it changes: the lookup (e8model.mjs: log1pmx chain, 1/512 octave, 4-bit chord), the tables, the span setup (genVP8.mjs), the cascades (8 slots),
// colH's offset in its page, and the page checks.
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rd = f => fs.readFileSync('build/' + f, 'utf8').replace(/\n$/, '');
const rep = (a, b, all) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 90)); if (!all && t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 90)); t = all ? t.split(a).join(b) : t.slice(0, i) + b + t.slice(i + a.length); };
const cut = (from, to, text) => { const a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error('cut: ' + from.slice(0, 60) + ' .. ' + to.slice(0, 60)); t = t.slice(0, a) + text + t.slice(b); };

// ---- 1. the model ----
{
  const m = rd('e8model.mjs'), mm = m.slice(m.indexOf('//@@E8MODEL-BEGIN\n') + '//@@E8MODEL-BEGIN\n'.length, m.indexOf('//@@E8MODEL-END'));
  cut('// ---- HFRAC=4 (2026-12-21): the exact fold ----', 'let HL, HF = null, HFL = null;',
`// ---- HFRAC=4 + E8 (2026-12-22): the 3-bit lookup (build/e8model.mjs is the one source of this block) ----
// Z = 16 base + u9 + f[ix] + cosC[c], in 1/512 octave: u9 is the distance's own 9 bits below its leading one (exact: no table), f = log2(1+u) - u is a byte
// (it never exceeds 44), cosC the column's cos. All three add in ONE byte after the position's top 5 bits are split off: S = (u9 & 15) + f + cosC <= 189.
// k = base + (ix >> 3) + (S >> 4) is the step (32 an octave), q = S & 15 how far into it; the height is E8[k] - round(dI[k] q / 16) in eighth pixels.
const HFOFF = +(process.env.HFOFF ?? 0);              // the build's offset of cosC, in 1/512 octave: where the signed error is nearest 0 (build/e8acc.mjs)
` + mm.replace(/\n$/, '') + '\n');
  rep("const e = Math.abs(Math.min(100, (4 * r.px + r.a - 2) / 4) - Math.min(100, ex)); sum += e; n++; worst = Math.max(worst, e);\n  }\n  console.log('HFRAC=4: exact fold, '",
      "const e = Math.abs(Math.min(100, (8 * r.px + r.a - 4) / 8) - Math.min(100, ex)); sum += e; n++; worst = Math.max(worst, e);\n  }\n  console.log('HFRAC=4 E8: 3-bit lookup, '");
}
// ---- 2. castRay ----
{
  const a = t.indexOf(';@@HFXHZ-BEGIN\n'), b = t.indexOf(';@@HFXHZ-END\n') + ';@@HFXHZ-END\n'.length;
  if (a < 0 || b < a) throw new Error('no HFXHZ block');
  t = t.slice(0, a) + rd('e8-castray.txt') + '\n' + t.slice(b);
}
// ---- 3. the tables ----
rep("hDI8T:  ${chunk(HF.dI8, 32).trim()}", "hDI16T: ${chunk(HF.dI16, 32).trim()}\nhS3T:   ${chunk(HF.s3, 32).trim()}");
rep("hLfyT:  ${chunk(HF.fy, 32).trim()}", "hLfyT:  ${chunk(HF.fy2, 32).trim()}");
rep("hLoT:   ${chunk(HF.eLo, 32).trim()}", "hLoT:   ${chunk(HF.eLoF, 32).trim()}");
rep("hxIxBT: { within: 24 }, hxOctT: { within: 24 }", "hxIxBT: { within: 25 }, hxOctT: { within: 25 }");
rep("hDI8T: 256, hDqT: { within: HF.dq.length }", "hDI16T: 256, hS3T: { within: 48 }, hDqT: 256");
{
  const a = t.indexOf('; the tables of the four-slot cycle, rotated'), b = t.indexOf('vpT:    ${chunk(VPTAB, 32).trim()}');
  if (a < 0 || b < a) throw new Error('no hpEnt tables');
  t = t.slice(0, a) +
"; the tables of the eight-slot cycle, rotated to start at r = 6 and one entry longer: indexed by W & 7 (the plain line: r = (W - 2) & 7) or (W & 7) + 1 (the vanishing point's: r = (W - 1) & 7)\n" +
"hpEntA: !byte <isYa2,<isYa1,<isYa8,<isYa7,<isYa6,<isYa5,<isYa4,<isYa3,<isYa2    ; the slot that starts the first group: 8 - r\n" +
"hpEntD: !byte <isYd2,<isYd1,<isYd8,<isYd7,<isYd6,<isYd5,<isYd4,<isYd3,<isYd2\n" +
"hpRA:   !byte 6,7,0,1,2,3,4,5,6                      ; r: the right-going first X is L + r + 1\n" +
"hpRD:   !byte 0,255,6,5,4,3,2,1,0                    ; 6 - r, as a byte: the left-going first X is R + 7 - r (the carry adds the 1)\n" +
"hpPA:   !byte <hpQa,<hpCa1,<hpCa2,<hpCa3,<hpCa4,<hpCa5,<hpCa6,<hpCa7   ; f = 0..7: where the chain of n + 1 stores is entered\n" +
"hpPD:   !byte <hpQd,<hpCd1,<hpCd2,<hpCd3,<hpCd4,<hpCd5,<hpCd6,<hpCd7\n" + t.slice(b);
}
// ---- 4. zero page ----
rep("dx3     = $d9                   ;   W & 3: the cyclic tables' index", "dx7     = $d9                   ;   W & 7: the cyclic tables' index");
rep("vpN     = $dd                   ;   the FRAME's vanishing column negated, as a byte (the left-going test's: R + vpN = R - vp)\n",
    "vpN     = $dd                   ;   the FRAME's vanishing column negated, as a byte (the left-going test's: R + vpN = R - vp)\nhpA     = $dc                   ;   the high end's eighth pixel, consumed by the start error's shifts\n");
// ---- 5. the span setup ----
{
  const a = t.indexOf(';@@HFPC-BEGIN\n'), b = t.indexOf(';@@HFPC-END\n') + ';@@HFPC-END\n'.length;
  if (a < 0 || b < a) throw new Error('no HFPC block');
  t = t.slice(0, a) + rd('vp-setup8.txt') + '\n' + t.slice(b);
}
// ---- 6. the cascades: eight slots ----
{
  const a = t.indexOf('const iscLoopL = () => {'), b = t.indexOf('const iscLoop = (d, step, tail) => {');
  if (a < 0 || b < a) throw new Error('no iscLoopL/R');
  let s = t.slice(a, b);
  s = s.split('[1, 2, 3, 4]').join('[1, 2, 3, 4, 5, 6, 7, 8]').split('colHs+${4 - k}').join('colHs+${8 - k}').split('"sty colHs+${4 - k},x"').join('"sty colHs+${8 - k},x"');
  s = s.replace("        dex\n        dex\n        dex\n        dex                     ; past the group's four columns (stored at colH-1..-4,x)", "        dex\n        dex\n        dex\n        dex\n        dex\n        dex\n        dex\n        dex                     ; past the group's eight columns (stored at colHs+7..0,x)");
  s = s.replace("        inx\n        inx\n        inx\n        inx                     ; past the group's four columns (stored at colHs+1..4,x)", "        inx\n        inx\n        inx\n        inx\n        inx\n        inx\n        inx\n        inx                     ; past the group's eight columns (stored at colHs+1..8,x)");
  if (s.includes('four columns')) throw new Error('cascade: a four-column group left');
  t = t.slice(0, a) + s + t.slice(b);
}
// ---- 7. colH sits eight above colHs ----
rep("colH    = ${hx16(COLH_AT + 4)}` : ", "colH    = ${hx16(COLH_AT + 8)}` : ");
rep("the stores are colHs+k,x and colH is 4 above, so X never goes below 0", "the stores are colHs+k,x and colH is 8 above, so X never goes below 0");
rep("COLH_AT + COLH_N + (HFPC ? 4 : 0)", "COLH_AT + COLH_N + (HFPC ? 8 : 0)");
// ---- 8. the page checks ----
rep("const hs = [1, 2, 3, 4].map(k => r.labels['isY' + d + k] >> 8); if (new Set(hs).size !== 1) throw new Error('HFPC: isY' + d + '1..4 span pages ' + hs.join(',') + ' (the entry patches only the low byte)'); }",
  "for (const [nm, ls] of [['isY' + d + '1..8', [1, 2, 3, 4, 5, 6, 7, 8].map(k => 'isY' + d + k)], ['hpC' + d + '1..7, hpQ' + d, [1, 2, 3, 4, 5, 6, 7].map(k => 'hpC' + d + k).concat('hpQ' + d)]]) { const hs = ls.map(l => r.labels[l] >> 8); if (new Set(hs).size !== 1) throw new Error('HFPC: ' + nm + ' span pages ' + hs.join(',') + ' (the entry patches only the low byte)'); } }");
rep("'isFTa..isDx', 'isFTd..isDn']", "'isFTa..isDx', 'isFTd..isDn', 'hpCa7..hpQa', 'hpCd7..hpQd']");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok E8');
