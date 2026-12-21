// genVP: writes build/vp-setup.txt, the HFPC=1 interpSpan setup with the VANISHING-POINT span (see its header comment)
// vp4: the setup as tight as it goes: no zero-page round trips (the bound and the entry slot are patched where they are known, the start
// column waits in hpR), the vanishing-point tests on the span's own columns, and the start error computed LAST so it is left in A.
import fs from 'fs';
const NL = '\n';
// the error start for a line that FALLS from the end Y/X indexes (idx: 'y' or 'x'): q = floor(a dx / 4), a = the high end's quarter pixel.
// It ends the setup: A = the cascade's start error (q for the left-going down-counter u, NOT q for the right-going e), then the registers.
const qBlock = (lbl, ix, left) => `${lbl}:   lda colHF,${ix}             ; q = a dx / 4, a = the high end's quarter pixel
        beq ${lbl}e
        cmp #$02
        bcc ${lbl}1
        beq ${lbl}2
        lda dxv                 ; a = 3: dx - ((dx + 3) >> 2)   (C is set, by the cmp: + 3)
        adc #$02
        lsr
        lsr
        eor #$ff
        sec
        adc dxv
        jmp ${lbl}e
${lbl}1:  lda dxv                 ; a = 1: dx >> 2
        lsr
        lsr
        jmp ${lbl}e
${lbl}2:  lda dxv                 ; a = 2: dx >> 1
        lsr
${left ? `${lbl}e:  ldx hpR                 ; the left cascade's down-counter u = dx - 1 - err starts at q: A = q;  X = R + 3 - r
        ldy hcur                ; Y = the high end's height
        sec                     ; the cascade runs with carry SET
hpJa:   jmp isYa1               ; PATCHED (low byte): the slot to start in` : `${lbl}e:  eor #$ff                ; e = err - dx = (dx - 1 - q) - dx = -1 - q = NOT q (see the cascade)
        ldx hpR                 ; X = L + r + 1 (the first group's X)
        ldy hcur                ; Y = the high end's height
        clc                     ; the cascade runs with carry CLEAR
hpJd:   jmp isYd1               ; PATCHED (low byte): the slot to start in`}
`;
// patch the four slots' steps (the register holds n, then n + 1), then fall into qBlock. Right-going: the index is Y (the high end L), the patches
// use X. Left-going: the index is X (the high end R), the patches use Y.
const tail = (d, ix, pr) => `hpT${d}:  lda colH,${ix}
        sta hcur                ; the high end's height
        ld${pr} hpN                 ; the steps: n, or n + 1 where the quarter-bit counter carries
        st${pr} isY${d}1+1
        st${pr} isY${d}2+1
        st${pr} isY${d}3+1
        st${pr} isY${d}4+1
        in${pr}                     ; n + 1
        lda hpF
        and #$03
        beq hpQ${d}
        cmp #$02
        bcc hpP${d}1
        beq hpP${d}2
        st${pr} isY${d}3+1             ; f = 3: slots 3, 2 and 4 step n + 1
hpP${d}2:  st${pr} isY${d}2+1             ; f = 2: slots 2 and 4
hpP${d}1:  st${pr} isY${d}4+1             ; f = 1: slot 4
`;
const out = `;@@HFPC-BEGIN
        ; ---- HFPC=1 + the VANISHING POINT: the integer Bresenham's loop, the quarter pixels in the PATCHES ----
        ; The height is P (colH) and a (colHF): V = 4P + a quarter pixels. A line's step is N = 4n + f quarter pixels over dx
        ; columns: an ordinary Bresenham error term (compared against dx itself) gains n a column, and the f quarter bits are a counter
        ; that carries into it, so a column adds n or n + 1 -- a pattern that repeats every four columns, the cascade's four slots. The counter
        ; starts at 0 in slot 1, so a step of f has ONE pattern (f = 1: slot 4 adds n + 1; 2: slots 2 and 4; 3: slots 2, 3 and 4; 0: none).
        ; THE LINE ALWAYS FALLS, from the span's HIGH end: a face's height is exactly linear in the column and reaches 0 at its
        ; VANISHING column, which the angle alone gives (vpA/vpB, once a frame, by axis: vp + 48, 0 = none). When that column lies beyond
        ; the low end (and within -42..201) the line runs from the high end to it: dx = the distance to it, N = V - 2 (V = 2 is height 0),
        ; and it runs ONE COLUMN FURTHER than the span, so the low end's own column is overridden by the line (steadier by far than
        ; the cast's, which carries its own ray noise). Else (no vanishing point in reach) it is the plain line between the two ends,
        ; still from the high end. So there are two cascades, right-going from L (isYd: dey, inx) and left-going from R (isYa: dey, dex).
        ; The first group is entered part-way (r + 1 columns of it) so the LAST group is whole and ends at the last column.
        ; The stores are colHs+k,x (colHs = colH - 4): X never goes below 0 and the SHY operand stays on page $fe.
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
        ldy faceIdT,x           ; this face's vanishing column: by the run's axis (runPFT bit 6)
        lda runPFT,y
        asl
        asl                     ; C = the axis
        lda vpA
        bcc hpV1
        lda vpB
hpV1:   sta hpV                 ; vp + 48, or 0: none in reach
        ldy spanL
        sec
        lda colHF,y
        sbc colHF,x
        sta hpF                 ; the low byte of  L - R
        lda colH,y
        sbc colH,x              ; A = n, the high byte: C set: L is the high end, C clear: R is
        bcs hpRh
        jmp hpLw                ; (out of branch range)
hpRh:   ; ---- L is the high end: the line falls to the right ----
        sta hpN
        lda hpV
        sbc spanR               ; (C set) vb - R; a borrow: the vanishing point is left of the span, or none
        bcc hpRn
        cmp #$31                ; vp = vb - 48 >= R + 1: it is beyond the low end (dvp = vp - L > W)
        bcc hpRn
        lda spanR               ; (C set) the vanishing point's line: the bottoms' bound is R + 1
        adc #$00
        sta isCFd+1
        lda hpV
        sec
        sbc spanL
        sbc #$30                ; dvp = vp - L  (C set)
        ldx dxv                 ; X = W
        sta dxv                 ; the error compares against dvp
        txa
        sbc #$01                ; the line runs W columns past L: r = (W - 1) & 3
        and #$03
        tax
        lda hpEntD,x            ; the slot that starts the first group: 4 - r (the low byte of a jmp: the four slots share a page)
        sta hpJd+1
        txa
        adc spanL               ; (C still set) L + r + 1: the first group's X
        sta hpR
        sec
        lda colHF,y
        sbc #$02                ; N = V - 2
        sta hpF
        lda colH,y
        sbc #$00
        sta hpN
        jmp hpTd
hpRn:   ldx spanR               ; the plain line from L: r = (W - 2) & 3, the bound R
        stx isCFd+1
        lda dxv
        sec
        sbc #$02
        and #$03
        tax
        lda hpEntD,x
        sta hpJd+1
        txa
        adc spanL               ; (C set) L + r + 1
        sta hpR
${tail('d', 'y', 'x')}${qBlock('hpQd', 'y')}        ; ---- R is the high end: the line falls to the left ----
hpLw:   sec
        lda colHF,x
        sbc colHF,y
        sta hpF                 ; the low byte of  R - L
        lda colH,x
        sbc colH,y
        sta hpN                 ; (C set: R is the high end)
        lda hpV
        beq hpLn                ; no vanishing point
        sbc spanL               ; vb - L (C set); a borrow: vp is left of L
        bcc hpLv
        cmp #$30                ; vp = vb - 48 < L: it is beyond the low end (dvp = R - vp > W)
        bcs hpLn
hpLv:   ldy spanL               ; the vanishing point's line: the bottoms' bound is L + 1 (the last column is L)
        iny
        sty isCFa+1
        eor #$ff                ; dvp = R - vp = W + 48 - (vb - L), mod 256 (it is 1..201)
        sec
        adc dxv
        clc
        adc #$30
        ldy dxv                 ; Y = W
        sta dxv                 ; the error compares against dvp
        tya
        sec
        sbc #$01                ; r = (W - 1) & 3
        and #$03
        tay
        lda hpEntA,y
        sta hpJa+1
        lda hpRevT,y            ; 2 - r, as a byte (the carry adds the 1)
        adc spanR               ; (C set) R + 3 - r: the first group's X
        sta hpR
        sec
        lda colHF,x
        sbc #$02                ; N = V - 2
        sta hpF
        lda colH,x
        sbc #$00
        sta hpN
        jmp hpTa
hpLn:   ldy spanL               ; the plain line from R: r = (W - 2) & 3, the bound L + 2 (the last column is L + 1)
        iny
        iny
        sty isCFa+1
        lda dxv
        sec
        sbc #$02
        and #$03
        tay
        lda hpEntA,y
        sta hpJa+1
        lda hpRevT,y
        adc spanR               ; (C set) R + 3 - r
        sta hpR
${tail('a', 'x', 'y')}${qBlock('hpQa', 'x', true)};@@HFPC-END
`;
fs.writeFileSync('build/vp-setup.txt', out);
console.log('ok', out.split(NL).length, 'lines');
