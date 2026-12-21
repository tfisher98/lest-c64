// patchVP: HFPC=1 + the vanishing-point span (build/vp-setup.txt is its setup; genVP.mjs writes it)
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rd = f => fs.readFileSync('build/' + f, 'utf8').replace(/\n$/, '');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 80)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 80)); t = t.slice(0, i) + b + t.slice(i + a.length); };

// 1. the setup block
{
  const a = t.indexOf(';@@HFPC-BEGIN\n'), b = t.indexOf(';@@HFPC-END\n') + ';@@HFPC-END\n'.length;
  if (a < 0 || b < a) throw new Error('no HFPC block');
  t = t.slice(0, a) + rd('vp-setup.txt') + '\n' + t.slice(b);
}
// 2. zero page
{
  const re = /\$\{HFPC \? `hpD     = \$d6[\s\S]*?` : `hfCnt/;
  if (!re.test(t)) throw new Error('no zp block');
  t = t.replace(re, () => "${HFPC ? `hpN     = $d6                   ; HFPC (interpSpan's setup; no split, so the split's cells are free): the line's step, whole pixels (n)\n" +
    "hpF     = $d7                   ;   and its quarter bits\n" +
    "hpB     = $d8                   ;   the bottoms' bound (and a temporary)\n" +
    "hpV     = $d9                   ;   this span's vanishing column + 48 (0: none in reach)\n" +
    "vpA     = $da                   ;   the FRAME's: the vanishing column + 48 of the faces whose runPFT bit 6 is clear (0: none in reach)\n" +
    "hpR     = $db                   ;   r: the first group's columns, less one\n" +
    "vpB     = $dd                   ;   ... and of the faces whose bit 6 is set\n" +
    "hpc2    = $df                   ;   the slow cascade's adc operands for slots 2..4 (slot 1's is dyv)\n" +
    "hpc3    = $e7\n" +
    "hpc4    = $e8\n" +
    "` : `hfCnt");
}
eval(fs.readFileSync('build/vp-sec3.txt', 'utf8'));
// 4. the tables
rep("hpEntD: !byte <isYd4,<isYd3,<isYd2,<isYd1\n", "hpEntD: !byte <isYd4,<isYd3,<isYd2,<isYd1\nhpRevT: !byte 2,1,0,255\nvpT:    ${chunk(VPTAB, 32).trim()}\n");
// 5. once a frame: the vanishing columns
rep("        lda #$00                ; explicit: the clears above leave A holding their own fill\n        sta nbnd\n",
`\${HFPC ? \`        ; ---- HFPC: the faces' vanishing columns, once a frame (see interpSpan's header) ----
        ; theta = wall angle - paq (quarter units, mod 512) of the ray PARALLEL to the wall: the y-plane faces' is -paq, the x-plane's is
        ; 256 - paq. Only one of the two can be within 45 degrees: u = (-paq) & 511, its low byte uL is a signed byte, -128..127, which
        ; vpT (theta = 0..128) gives, mirrored for the negatives, and bit 8 of u says which: it matches uL's bit 7 for the y-plane walls, differs for the x-plane's.
        sec
        lda #$00
        sbc paqL
        tax                     ; X = uL
        lda #$00
        sbc paqH                ; bit 0: bit 8 of -paq
        lsr                     ; C = it
        txa
        rol                     ; C = bit 7 of uL; A bit 0 = bit 8 of u
        and #$01
        adc #$00                ; 0, 2: they agree (the y-plane walls); 1: they differ
        lsr                     ; C = they differ
        txa
        bpl hpVp                ; theta >= 0: the table
        eor #$ff                ; theta < 0: k = 256 - uL, vb = 255 - vpT[k] (the table's odd symmetry)
        tax
        lda vpT+1,x
        eor #$ff
        bne hpVq                ; always (vb is 6..249)
hpVp:   lda vpT,x
hpVq:   ldx #$00
        bcs hpVx
        stx vpA                 ; the x-plane faces have none
        sta vpB
        beq hpVd                ; always (Z from the ldx #$00)
hpVx:   sta vpA
        stx vpB
hpVd:
\` : ''}        lda #$00                ; explicit: the clears above leave A holding their own fill
        sta nbnd
`);
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
