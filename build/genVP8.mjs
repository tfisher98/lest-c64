// genVP8: writes build/vp-setup8.txt, the HFPC=1 interpSpan setup for EIGHT slots and eighth pixels (genVP.mjs's, generalized)
// The height is P (colH) and a (colHF, 0..7): V = 8P + a eighths. A line's step is N = 8n + f over dx columns; a column adds n or n + 1, a pattern
// that repeats every EIGHT columns -- the cascade's eight slots. The n + 1 slots NEST (f = 1: slot 8; 2: 8, 4; 3: 8, 4, 2; 4: + 6; 5: + 1; 6: + 5; 7: + 3,
// the bit-reversal order), which a plain floor pattern does not, but the simulation (build/hvp.mjs E8=1) puts the two at 6266 vs 6268 returns: so the patches
// are a CHAIN of stores that a jump enters f stores from its end.
import fs from 'fs';
const NL = '\n';
const NEST = [8, 4, 2, 6, 1, 5, 3, 7];
const CHAIN = NEST.slice(0, 7).reverse();             // 3,5,1,6,2,4,8: the last f of them are the n + 1 slots (f = 8 would be all eight: that is n + 1 itself)
// the error start for a line that FALLS from the end idx: q = floor(a dx / 8), a = the high end's eighth pixel, saved in hpA before the dispatch.
// Horner from the low bit, each step  acc = (acc + bit * dx) >> 1  (9 bits: the adc's carry goes in through ror; a clear bit has C = 0, so the ror is an lsr)
// It ends the setup: A = the cascade's start error (q for the left-going down-counter u, NOT q for the right-going e), then the registers.
const qBlock = (lbl, left) => `${lbl}:   lda #$00                ; q = a dx / 8, a = the high end's eighth pixel (hpA)
        lsr hpA                 ; step 0: acc = (b0 dx) >> 1  (the accumulator is 0, so no add: a load)
        bcc ${lbl}0
        lda dxv
${lbl}0:  lsr
${[1, 2].map(i => `        lsr hpA
        bcc ${lbl}${i}
        clc
        adc dxv
${lbl}${i}:  ror`).join(NL)}
${left ? `        ldx hpR                 ; the left cascade's down-counter u = dx - 1 - err starts at q: A = q;  X = R + 7 - r
        ldy hcur                ; Y = the high end's height
        sec                     ; the cascade runs with carry SET
hpJd:   jmp isYd1               ; PATCHED (low byte): the slot to start in` : `        eor #$ff                ; e = err - dx = (dx - 1 - q) - dx = -1 - q = NOT q (see the cascade)
        ldx hpR                 ; X = L + r + 1 (the first group's X)
        ldy hcur                ; Y = the high end's height
        clc                     ; the cascade runs with carry CLEAR
hpJa:   jmp isYa1               ; PATCHED (low byte): the slot to start in`}
`;
// patch the eight slots' steps (the register holds n, then n + 1), then fall into qBlock. Right-going: the index is Y (the high end L), the patches
// use X. Left-going: the index is X (the high end R), the patches use Y. The eighth pixel is saved first, which frees the index register for the dispatch.
const tail = (d, ix, pr) => {
  const po = ix;                                      // the dispatch indexes with the end's own register, free once its eighth pixel is saved
  return `hpT${d}:  ld${po} hpF                 ; f = 0..7: enter the chain f stores from its end
        lda hpP${d.toUpperCase()},${po}
        sta hpPj${d}+1
        ld${pr} hpN                 ; the steps: n, or n + 1 where the eighth-bit counter carries
hpT${d}1:                               ; (the vanishing-point paths enter here: the chain's entry is patched and n is in the register already)
${[1, 2, 3, 4, 5, 6, 7, 8].map(k => `        st${pr} isY${d}${k}+1`).join(NL)}
        in${pr}                     ; n + 1
hpPj${d}:  jmp hpQ${d}                  ; PATCHED (low byte): f = 0 is the end of the chain
${CHAIN.map((s, i) => `hpC${d}${7 - i}:  st${pr} isY${d}${s}+1${i === 0 ? '             ; f = 7 enters here: slots 3, 5, 1, 6, 2, 4, 8, the last f of them are the n + 1 ones' : ''}`).join(NL)}
`;
};
const out = `;@@HFPC-BEGIN
        ; ---- HFPC=1 + the VANISHING POINT: the integer Bresenham's loop, the eighth pixels in the PATCHES ----
        ; The height is P (colH) and a (colHF, 0..7): V = 8P + a eighth pixels. A line's step is N = 8n + f eighths over dx
        ; columns: an ordinary Bresenham error term (compared against dx itself) gains n a column, and the f eighth bits are a counter
        ; that carries into it, so a column adds n or n + 1 -- a pattern that repeats every eight columns, the cascade's eight slots. The
        ; n + 1 slots NEST: f = 1 steps slot 8; 2: 8 and 4; 3: 8, 4 and 2; 4: + 6; 5: + 1; 6: + 5; 7: + 3 (bit reversal), so the patches are one
        ; chain of stores that a patched jump enters f stores from its end. (A floor pattern spreads the f the most evenly; the nested order
        ; measures the same in the shimmer simulation, build/hvp.mjs E8=1: 6266 returns against 6268.)
        ; THE LINE ALWAYS FALLS, from the span's HIGH end: a face's height is exactly linear in the column and reaches 0 at its
        ; VANISHING column, which the angle alone gives (once a frame: vpR, the column, vpN, its negative, vpAx, the axis that has one). When that column lies beyond
        ; the low end (and within -42..201 columns) the line runs from the high end to it: dx = the distance to it, N = V - 4 (V = 4 is height 0),
        ; and it runs ONE COLUMN FURTHER than the span, so the low end's own column is overridden by the line (steadier by far than
        ; the cast's, which carries its own ray noise). Else (no vanishing point in reach) it is the plain line between the two ends,
        ; still from the high end. So there are two cascades, right-going from L (isYa: dey, inx) and left-going from R (isYd: dey, dex).
        ; The first group is entered part-way (r + 1 columns of it) so the LAST group is whole and ends at the last column.
        ; The stores are colHs+k,x (colHs = colH - 8): X never goes below 0 and the SHY operand stays on page $fe.
        ; (vp5: the direction of a span with the vanishing point beyond it is the vanishing point's side, not the ends' heights.)
        ; The setup keeps nothing in the zero page it can patch or hold in a register: the bound (isCF*) and the entry slot (hp J*) are patched where
        ; they are known, hpR carries the start column, and the start error is worked out last, so it is in A when the cascade starts.
interpSpan:
isSub:
        !byte $a7,spanR         ; = "lax spanR" (LAX zp, undocumented and stable): A = X = R
        sec
        sbc spanL
        sta dxv                 ; W = R - L
        cmp #$02
        bcc isRt                ; no interior columns (C is set from here on)
        and #$07
        sta dx7                 ; W & 7: the index of the cyclic tables below (r = (W - 2) & 7 for the plain line, (W - 1) & 7 for the vanishing point's:
                                ; the tables are the eight-slot cycle rotated to start at r = 6 and run one entry on, so it is dx7 or dx7 + 1)
        ldy faceIdT,x           ; this face's axis (runPFT bit 6), against the frame's: the axis whose faces have a vanishing point
        lda runPFT,y
        and #$40
        eor vpAx
        bne hpCh                ; the other axis: none in reach, the plain line, whichever end is high
        ; THE DIRECTION FOLLOWS THE VANISHING POINT when it is beyond the span: the wall's height falls toward it, so the end nearest it is the low end
        ; (the heights of the two ends only say the same, up to their noise, and the chain that compares them is skipped).
        lda vpR                 ; the frame's vanishing column: 0..201 (past 159: right of the screen); 0 for one left of column 0
        cmp spanR
        beq hpCh                ; = R: not beyond it
        bcc hpLt                ; < R (C clear): it may be beyond L
        ; ---- the vanishing point is right of R: the line falls to the right from L, through it ----
hpRv:   ldy spanL
        lda colH,y
        sta hcur
        eor #$fe                ; 254 is the lookup's SENTINEL for a height too tall to read, never a height (it is the highest colH there is, and
        beq hpSa                ; the eor keeps C): a saturated high end, see hpSa
        txa                     ; (X is R; C set) the bottoms' bound is R + 1
        adc #$00
        sta isCFa+1
        lda vpR
        sec
        sbc spanL               ; dvp = vp - L
        sta dxv                 ; the error compares against dvp
        ldx dx7
        lda hpEntA+1,x          ; r = (W - 1) & 7
        sta hpJa+1
        lda hpRA+1,x
        adc spanL               ; (C set) L + r + 1
        sta hpR
        sec
        lda colHF,y
        sta hpA                 ; the high end's eighth pixel, for the start error
        sbc #$04                ; N = V - 4
        and #$07                ; f (and keeps the borrow for the sbc below)
        tax
        lda hpPA,x
        sta hpPja+1             ; the chain's entry, patched here: X is free
        lda hcur
        sbc #$00
        tax                     ; n
        jmp hpTa1
hpSa:   jmp hpCh                ; (swCmp splits a span with ONE saturated end, so both are: the line between two saturated ends is flat and full
                                ; height, and a line from the high end through the vanishing point would fall away from it, to 41 at the screen's edge.
                                ; dxv is W and X is R still: the plain line)
hpLt:   lda spanR
        adc vpN                 ; dvp = R - vp, 0..201 (vp < R, so it cannot wrap; vpN = -vp as a byte)
        cmp dxv
        beq hpCh
        bcc hpCh                ; dvp <= W: vp is not left of L
        ; ---- the vanishing point is left of L: the line falls to the left from R, through it (A = dvp, C set) ----
hpLv:   sta dxv                 ; the error compares against dvp
        lda colH,x
        sta hcur
        eor #$fe
        beq hpSb                ; the high end saturated (the sentinel): the plain line, as hpSa
        ldy spanL               ; the bottoms' bound is L + 1 (the last column is L)
        iny
        sty isCFd+1
        ldy dx7
        lda hpEntD+1,y          ; the slot that starts the first group: 8 - r, r = (W - 1) & 7 (the low byte of a jmp: the eight slots share a page)
        sta hpJd+1
        lda hpRD+1,y            ; 6 - r, as a byte (the carry adds the 1)
        adc spanR               ; (C set) R + 7 - r: the first group's X
        sta hpR
        sec
        lda colHF,x
        sta hpA
        sbc #$04                ; N = V - 4
        and #$07                ; f
        tay
        lda hpPD,y
        sta hpPjd+1             ; the chain's entry, patched here: Y is free
        lda hcur
        sbc #$00
        tay                     ; n
        jmp hpTd1
hpSb:   lda spanR
        sec
        sbc spanL
        sta dxv                 ; W again (X is R still)
        jmp hpCh
hpCh:   ldy spanL               ; no vanishing point beyond the span: which end is high?
        sec
        lda colHF,y
        sta hpA                 ; (if L is the high end)
        sbc colHF,x
        and #$07
        sta hpF                 ; the low three bits of  L - R (the and keeps the borrow)
        lda colH,y
        sta hcur                ; the high end's height, if it is L
        sbc colH,x              ; A = n, the high byte: C set: L is the high end, C clear: R is
        bcs hpRh
        jmp hpLw                ; (out of branch range)
hpRh:   ; ---- L is the high end: the plain line falls to the right ----
        sta hpN
        stx isCFa+1             ; the bound R (X is still R)
        ldx dx7
        lda hpEntA,x          ; the slot that starts the first group: 8 - r, r = (W - 2) & 7
        sta hpJa+1
        lda hpRA,x            ; r
        adc spanL               ; (C set) L + r + 1: the first group's X
        sta hpR
${tail('a', 'y', 'x')}${qBlock('hpQa', false)}        ; ---- R is the high end: the plain line falls to the left ----
hpLw:   sec
        lda colHF,x
        sta hpA
        sbc colHF,y
        and #$07
        sta hpF                 ; the low three bits of  R - L
        lda colH,x
        sta hcur                ; R is the high end
        sbc colH,y
        sta hpN
hpLn:   iny                     ; (Y = L) the bound L + 2 (the last column is L + 1)
        iny
        sty isCFd+1
        ldy dx7
        lda hpEntD,y          ; r = (W - 2) & 7
        sta hpJd+1
        lda hpRD,y
        adc spanR               ; (C set) R + 7 - r
        sta hpR
${tail('d', 'x', 'y')}${qBlock('hpQd', true)};@@HFPC-END
`;
fs.writeFileSync('build/vp-setup8.txt', out);
console.log('ok', out.split(NL).length, 'lines');
