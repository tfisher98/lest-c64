// genVP: writes build/vp-setup.txt, the HFPC=1 interpSpan setup with the VANISHING-POINT span (see its header comment)
import fs from 'fs';
const NL = '\n';
// the error start for a line that FALLS from the end Y/X indexes (idx: 'y' or 'x'): errv = dx - 1 - q, q = floor(a dx / 4)
const qBlock = (lbl, ix, left) => `${lbl}:   lda colHF,${ix}             ; q = a dx / 4, a = the high end's quarter pixel
        beq ${lbl}e
        cmp #$02
        bcc ${lbl}1
        beq ${lbl}2
        lda dxv                 ; a = 3: dx - ((dx + 3) >> 2)   (C is set: + 3)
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
${left ? `${lbl}e:  sta errv                ; the left cascade's down-counter u = dx - 1 - err starts at q` : `${lbl}e:  eor #$ff                ; e = err - dx = (dx - 1 - q) - dx = -1 - q = NOT q (see the cascade)
        sta errv`}
        lda colH,${ix}
        sta hcur                ; the high end's height
`;
const tailL = () => `hpTa:  lda hpB                 ; the bottom's bound
        sta isCFa+1
        ldx hpR
        lda hpEntA,x            ; the slot that starts the first group: 4 - r (the low byte of a jmp: the four slots share a page)
        sta hpJa+1
        ldx hpN                 ; X = n
        ldy hpN
        iny                     ; Y = n + 1
        stx isYa1+1             ; the sbc steps: n, or n + 1 where the quarter-bit counter carries
        stx isYa2+1
        stx isYa3+1
        stx isYa4+1
        lda hpF
        and #$03
        beq hpEa
        cmp #$02
        bcc hpPa1
        beq hpPa2
        sty isYa3+1             ; f = 3: slots 3, 2 and 4 step n + 1
hpPa2:  sty isYa2+1             ; f = 2: slots 2 and 4
hpPa1:  sty isYa4+1             ; f = 1: slot 4
hpEa:   ldx hpR                 ; X = R + 3 - r
        lda hpRevT,x
        clc
        adc spanR
        tax
        ldy hcur
        lda errv
        sec                     ; the cascade runs with carry SET
hpJa:   jmp isYa1               ; PATCHED (low byte): the slot to start in
`;
const tail = () => `hpTd:  lda hpB                 ; the bottom's bound
        sta isCFd+1
        ldx hpR
        lda hpEntD,x            ; the slot that starts the first group: 4 - r (the low byte of a jmp: the four slots share a page)
        sta hpJd+1
        ldx hpN                 ; X = n
        ldy hpN
        iny                     ; Y = n + 1
        stx isYd1+1             ; the adc steps: n, or n + 1 where the quarter-bit counter carries
        stx isYd2+1
        stx isYd3+1
        stx isYd4+1
        lda hpF
        and #$03
        beq hpEd
        cmp #$02
        bcc hpPd1
        beq hpPd2
        sty isYd3+1             ; f = 3: slots 3, 2 and 4 step n + 1
hpPd2:  sty isYd2+1             ; f = 2: slots 2 and 4
hpPd1:  sty isYd4+1             ; f = 1: slot 4
hpEd:   lda spanL               ; X = L + r + 1 (the first group's X)
        sec
        adc hpR
        tax
        ldy hcur
        lda errv
        clc                     ; the cascade runs with carry CLEAR
hpJd:   jmp isYd1               ; PATCHED (low byte): the slot to start in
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
        sbc #$30                ; vp = vb - 48 (C set); a borrow: none, or left of column 0 -- never right of R
        bcc hpRn
        sbc spanL               ; dvp = vp - L
        bcc hpRn
        cmp dxv
        bcc hpRn
        beq hpRn                ; dvp <= W: the vanishing point is not beyond the low end
        sta hpB                 ; dvp
        lda dxv                 ; (C set) the line runs W columns past L: r = (W - 1) & 3
        sbc #$01
        and #$03
        sta hpR
        lda hpB
        sta dxv                 ; the error compares against dvp
        ldx spanR
        inx
        stx hpB                 ; the bottoms' bound: R + 1
        sec
        lda colHF,y
        sbc #$02                ; N = V - 2
        sta hpF
        lda colH,y
        sbc #$00
        sta hpN
        jmp hpQd
hpRn:   ldx spanR               ; the plain line from L: r = (W - 2) & 3, the bound R
        stx hpB
        lda dxv
        sec
        sbc #$02
        and #$03
        sta hpR
${qBlock('hpQd', 'y')}${tail()}        ; ---- R is the high end: the line falls to the left ----
hpLw:   sec
        lda colHF,x
        sbc colHF,y
        sta hpF                 ; the low byte of  R - L
        lda colH,x
        sbc colH,y
        sta hpN
        lda hpV
        beq hpLn                ; no vanishing point
        lda spanR
        clc
        adc #$30
        sec
        sbc hpV                 ; dvp = R - vp  (vb = vp + 48); a borrow: vp is right of R
        bcc hpLn
        cmp dxv
        bcc hpLn
        beq hpLn                ; dvp <= W: not beyond the low end
        sta hpB                 ; dvp
        lda dxv                 ; (C set) W columns: r = (W - 1) & 3
        sbc #$01
        and #$03
        sta hpR
        lda hpB
        sta dxv
        ldy spanL
        iny
        sty hpB                 ; the bottoms' bound: L + 1 (the last column is L)
        sec
        lda colHF,x
        sbc #$02                ; N = V - 2
        sta hpF
        lda colH,x
        sbc #$00
        sta hpN
        jmp hpQa
hpLn:   ldy spanL               ; the plain line from R: r = (W - 2) & 3, the bound L + 2 (the last column is L + 1)
        iny
        iny
        sty hpB
        lda dxv
        sec
        sbc #$02
        and #$03
        sta hpR
${qBlock('hpQa', 'x', true)}${tailL()};@@HFPC-END
`;
fs.writeFileSync('build/vp-setup.txt', out);
console.log('ok', out.split(NL).length, 'lines');
