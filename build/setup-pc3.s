interpSpan:
isSub:
        lda spanR
        sec
        sbc spanL
        sta dxv
        cmp #$02
        bcc isRt
        ldx spanL
        ldy spanR
        lda colH,x
        sta hcur
        lda colHF,x
        sta hfA
        lda colH,y
        sec
        sbc hcur
        bcc hpFl
        sta hpD
        lda colHF,y
        sec
        sbc hfA
        sta hfB
        lda hpD
        sbc #$00
        bcc hpFz
        sta hpNn
        lda #$00
        sta syNeg
        lda hfA
        jmp hpC
hpFl:   eor #$ff
        clc
        adc #$01
        sta hpD
        lda hfA
        sec
        sbc colHF,y
        sta hfB
        lda hpD
        sbc #$00
        sta hpNn
        jmp hpFm
hpFz:   lda #$00
        sec
        sbc hfB
        sta hfB
        lda #$00
        sta hpNn
hpFm:   lda #$01
        sta syNeg
        lda #$04
        sec
        sbc hfA
hpC:    tax
        lda hfB
        and #$03
        lsr
        ror
        ror
        sta hpF
        lda dxv
        dex
        bmi hpZ
        beq hpM1
        dex
        beq hpM2
        dex
        beq hpM3
        sec
        sbc #$01
        jmp hpEs
hpM3:   lsr
        sta hpU
        lsr
        clc
        adc hpU
        jmp hpEs
hpM1:   lsr
hpM2:   lsr
        jmp hpEs
hpZ:    lda #$00
hpEs:   sta errv
        lda dxv
        sec
        sbc #$02
        and #$03
        sta hpR
        lda spanR
        ldx syNeg
        bne hpPd
        sta isCFa+1
        sta isCSa+1
        lda dxv
        sta isXa1+1
        sta isXa2+1
        sta isXa3+1
        sta isXa4+1
        ldx hpR
        lda hpEntA,x
        sta hpJa+1
        lda #$00
        ldx hpNn
        ldy hpNn
        iny
        clc
        stx isYa1+1
        stx dyv
        adc hpF
        bcc hpA1
        sty isYa1+1
        sty dyv
        clc
hpA1:
        stx isYa2+1
        stx hpc2
        adc hpF
        bcc hpA2
        sty isYa2+1
        sty hpc2
        clc
hpA2:
        stx isYa3+1
        stx hpc3
        adc hpF
        bcc hpA3
        sty isYa3+1
        sty hpc3
        clc
hpA3:
        stx isYa4+1
        stx hpc4
        adc hpF
        bcc hpA4
        sty isYa4+1
        sty hpc4
        clc
hpA4:
        lda spanL
        sec
        adc hpR
        tax
        ldy hcur
        lda errv
        clc
hpJa:   jmp isYa1
hpPd:   sta isCFd+1
        sta isCSd+1
        lda dxv
        sta isXd1+1
        sta isXd2+1
        sta isXd3+1
        sta isXd4+1
        ldx hpR
        lda hpEntD,x
        sta hpJd+1
        lda #$00
        ldx hpNn
        ldy hpNn
        iny
        clc
        stx isYd1+1
        stx dyv
        adc hpF
        bcc hpD1
        sty isYd1+1
        sty dyv
        clc
hpD1:
        stx isYd2+1
        stx hpc2
        adc hpF
        bcc hpD2
        sty isYd2+1
        sty hpc2
        clc
hpD2:
        stx isYd3+1
        stx hpc3
        adc hpF
        bcc hpD3
        sty isYd3+1
        sty hpc3
        clc
hpD3:
        stx isYd4+1
        stx hpc4
        adc hpF
        bcc hpD4
        sty isYd4+1
        sty hpc4
        clc
hpD4:
        lda spanL
        sec
        adc hpR
        tax
        ldy hcur
        lda errv
        clc
hpJd:   jmp isYd1
