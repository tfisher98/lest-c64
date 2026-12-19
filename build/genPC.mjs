// genPC: writes build/pc-setup.txt, HFPC's interpSpan setup (see its header comment)
import fs from 'fs';
const blk = d => {
  const D = d.toUpperCase();
  const stY = `${[1, 2, 3, 4].map(k => `        stx isY${d}${k}+1`).join('\n')}\n        stx dyv\n        stx hpc2\n        stx hpc3\n        stx hpc4`;
  return `        txa
        sta isCF${d}+1             ; the bottoms' bounds: X < spanR is "four more"
        sta isCS${d}+1
        lda dxv
${[1, 2, 3, 4].map(k => `        sta isX${d}${k}+1`).join('\n')}
        sec
        sbc #$02
        and #$03                ; r + 1 = the first group's columns
        sta hpR
        tax
        lda hpEnt${D},x         ; the slot that starts it, 4 - r (the low byte of a jmp: the four slots share a page)
        sta hpJ${d}+1
        tya
        tax                     ; X = n
        iny                     ; Y = n + 1
${stY.replace(/stx isY/g, 'stx isY')}
        lda hpF                 ; the pattern for f (the counter starts at 0 in slot 1)
        and #$03
        beq hpE${d}
        cmp #$02
        bcc hpP${d}1
        beq hpP${d}2
        sty isY${d}3+1          ; f = 3: slots 3, 2 and 4 add n + 1
        sty hpc3
hpP${d}2: sty isY${d}2+1         ; f = 2: slots 2 and 4
        sty hpc2
hpP${d}1: sty isY${d}4+1         ; f = 1: slot 4
        sty hpc4
hpE${d}: lda spanL              ; X = L + r + 1
        sec
        adc hpR
        tax
        ldy hcur
        lda errv
        clc
hpJ${d}: jmp isY${d}1            ; PATCHED (low byte): the slot to start in
`;
};
const head = fs.readFileSync('build/pc-head.txt', 'utf8');
const out = head
  + blk('d').replace(/^/, '')                       // falling falls in here, after its error adjust (in the head)
  + `hpRs:   eor #$ff                ; rising: the step is the negation of L - R
        tay
        lda #$00
        sec
        sbc hpF
        sta hpF                 ; (C is set if the low byte was 0)
        tya
        adc #$00
        tay                     ; Y = n
` + blk('a') + ';@@HFPC-END\n';
fs.writeFileSync('build/pc-setup.txt', out);
console.log('ok', out.split('\n').length, 'lines');
