// patchL: the run-length ("span based") Bresenham for the wide spans, replacing the split for all but the rare ones (N 1..4, steps of 64+ pixels)
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rd = f => fs.readFileSync('build/' + f, 'utf8').replace(/\r\n/g, '\n');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };

rep("if (HFSPAN && !IS_TAIL()) throw new Error('HFRAC span split needs IS_TAIL (the exits are jmp seamSpan, patched)');",
    "if (HFSPAN && !IS_TAIL()) throw new Error('HFRAC span split needs IS_TAIL (the exits are jmp seamSpan, patched)');\n" + rd('g4-fn.txt'));
// isSub: every width goes on; the wide ones branch off once N is known
rep("        cmp #$02\n        bcc isRt                ; no interior columns\n        cmp #$40\n        bcs hfSplit             ; 64 or wider: two pieces\n        ldx spanL\n        lda colH,x\n        sta hcur                ; P of the left end",
    "        cmp #$02\n        bcc isRt                ; no interior columns\n        ldx spanL\n        lda colH,x\n        sta hcur                ; P of the left end");
rep("hfDn:   sta dyv\n", "hfDn:   ldx dxv\n        cpx #$40\n        bcs hfWide              ; 64 or wider: the run-length line (or the split)\n        sta dyv\n");
rep("hfRn:   sta dyv\n", "hfRn:   ldx dxv\n        cpx #$40\n        bcs hfWide\n        sta dyv\n");
rep("hfStp:  sta dyv                 ; f = 0: N = |dP|, T = dx, the unit dx >> 2\n",
    "hfStp:  ldx dxv\n        cpx #$40\n        bcc hfStn\n        lda dxv\n        jmp hfSplit             ; 64 or wider and 64 pixels or more: the split\nhfStn:  sta dyv                 ; f = 0: N = |dP|, T = dx, the unit dx >> 2\n");
rep("interpSpan:\nisSub:\n", rd('g4-wide.txt') + "interpSpan:\nisSub:\n");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
