// unpatchL: take the run-length wide-span code back out (patch L and what followed), leaving the tightened span setup of patch K
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };
const cut = (a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('markers: ' + a.slice(0, 50)); t = t.slice(0, i) + t.slice(j); };

{ // the hfWideRun function: from its comment to its closing  jmp hfR${d}`;
  const BT = String.fromCharCode(96), endMark = 'jmp hfR${d}' + BT + ';\n';
  const i = t.indexOf('// HFRAC span, wide runs (dx >= 64): the run loop for one direction.'), e = t.indexOf(endMark, i);
  if (i < 0 || e < 0) throw new Error('fn');
  t = t.slice(0, i) + t.slice(e + endMark.length);
}
cut('const HFRUNMAX = ', 'const HFSITES = ');
cut('        ; ---- WIDE SPANS (64 columns or more): the run-length Bresenham', 'interpSpan:\nisSub:\n');
rep("        cmp #$02\n        bcc isRt                ; no interior columns\n        ldx spanL\n        lda colH,x\n        sta hcur                ; P of the left end",
    "        cmp #$02\n        bcc isRt                ; no interior columns\n        cmp #$40\n        bcs hfSplit             ; 64 or wider: two pieces\n        ldx spanL\n        lda colH,x\n        sta hcur                ; P of the left end");
rep("hfDn:   ldx dxv\n        cpx #$40\n        bcs hfWide              ; 64 or wider: the run-length line (or the split)\n        sta dyv\n", "hfDn:   sta dyv\n");
rep("hfRn:   ldx dxv\n        cpx #$40\n        bcs hfWide\n        sta dyv\n", "hfRn:   sta dyv\n");
rep("hfStp:  ldx dxv\n        cpx #$40\n        bcc hfStn\n        lda dxv\n        jmp hfSplit             ; 64 or wider and 64 pixels or more: the split\nhfStn:  sta dyv                 ; f = 0: N = |dP|, T = dx, the unit dx >> 2\n",
    "hfStp:  sta dyv                 ; f = 0: N = |dP|, T = dx, the unit dx >> 2\n");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
