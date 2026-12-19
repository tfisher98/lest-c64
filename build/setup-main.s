interpSpan:
        lda spanR
        sec
        sbc spanL
        sta dxv
        cmp #$02
        bcc isRt
        ldx spanL
        lda colH,x
        sta hcur
        ldx spanR
        lda colH,x
        sec
        sbc hcur
        bcs isPos
        eor #$ff
        clc
        adc #$01
        sta dyv
        lda #$01
        sta syNeg
        jmp isErr
isPos:  sta dyv
        lda #$00
        sta syNeg
isErr:  lda dxv
        lsr
        sta errv
        lda spanL
        sta col
        lda spanR
        sec
        sbc #$04
        bcs isLim
        lda #$00
isLim:  tax
        ldy hcur
        lda syNeg
        bne isLimD
        stx isCFa+1
        stx isCSa+1
        lda dyv
        sta isYa1+1
        sta isYa2+1
        sta isYa3+1
        sta isYa4+1
        lda dxv
        sta isXa1+1
        sta isXa2+1
        sta isXa3+1
        sta isXa4+1
        lda errv
        ldx spanL
        jmp isCFa
isLimD: stx isCFd+1
        stx isCSd+1
        lda dyv
        sta isYd1+1
        sta isYd2+1
        sta isYd3+1
        sta isYd4+1
        lda dxv
        sta isXd1+1
        sta isXd2+1
        sta isXd3+1
        sta isXd4+1
        lda errv
        ldx spanL
        jmp isCFd
