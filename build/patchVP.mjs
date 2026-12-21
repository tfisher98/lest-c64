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
    "vpAx    = $d8                   ;   the FRAME's: the axis (runPFT bit 6: $40 or 0) whose faces have the vanishing point\n" +
    "dx3     = $d9                   ;   W & 3: the cyclic tables' index\n" +
    "vpR     = $da                   ;   the FRAME's vanishing column, 0..201 (0 for one left of column 0: it is the right-going test's only)\n" +
    "hpR     = $db                   ;   the first group's X\n" +
    "vpN     = $dd                   ;   the FRAME's vanishing column negated, as a byte (the left-going test's: R + vpN = R - vp)\n" +
    "` : `hfCnt");
}
eval(fs.readFileSync('build/vp-sec3.txt', 'utf8'));
// HFFIT (default on): the row's log, LF[y], is the MEAN over the row's own distances of (the true K - m), not the log at the row's centre
// less a bias: m (the three bits below the row) adds one eighth a step, but the log's own slope across a row is 0.9..1.8 eighths, so the
// centre is the wrong place to pin it (build/hlooks.mjs: the model, 9412 -> 8898 returns with the code unchanged)
rep("  const LF = [...Array(HROWS)].map((_, y) => Math.max(0, Math.round(8 * lgk(hJofY(y) + hBinW(y) / 2)) + HF_BIAS));",
"  let LF;\n" +
"  if (process.env.HFFIT !== '0') { const sum = new Float64Array(HROWS), cnt = new Float64Array(HROWS);\n" +
"    for (let d = 1; d < 24 * 256; d++) { const H = d >> 8, Lo = d & 255, sh = HZSHIFT(H), y = HZBASE[H] | (Lo >> sh), m = (Lo >> (sh - 3)) & 7; sum[y] += 8 * lgk(d / 8) - m; cnt[y]++; }\n" +
"    LF = [...Array(HROWS)].map((_, y) => cnt[y] ? Math.max(0, Math.round(sum[y] / cnt[y])) : 0);\n" +
"  } else LF = [...Array(HROWS)].map((_, y) => Math.max(0, Math.round(8 * lgk(hJofY(y) + hBinW(y) / 2)) + HF_BIAS));");
// (tried and dropped: the lookup's stores with V in Y and X for the column -- 2 cycles a cast, 2 bytes less, which tips the compaction's hot-loop
// padding into an oscillation that never settles; the gain is 16 cycles a frame)
// HFRAC=3 (the linear lookup) can take the vanishing-point span too: the span only reads colH and colHF
rep("const HFPC = process.env.HFRAC === '2' && process.env.HFPC === '1';", "const HFPC = (process.env.HFRAC === '2' || process.env.HFRAC === '3') && process.env.HFPC === '1';");
// 4. the tables
rep("hpEntA: !byte <isYa4,<isYa3,<isYa2,<isYa1\nhpEntD: !byte <isYd4,<isYd3,<isYd2,<isYd1\n",
  "; the tables of the four-slot cycle, rotated to start at r = 2 and one entry longer: indexed by W & 3 (the plain line: r = (W - 2) & 3) or (W & 3) + 1 (the vanishing point's: r = (W - 1) & 3)\n" +
  "hpEntA: !byte <isYa2,<isYa1,<isYa4,<isYa3,<isYa2    ; the slot that starts the first group: 4 - r\n" +
  "hpEntD: !byte <isYd2,<isYd1,<isYd4,<isYd3,<isYd2\n" +
  "hpRA:   !byte 2,3,0,1,2                              ; r: the right-going first X is L + r + 1\n" +
  "hpRD:   !byte 0,255,2,1,0                            ; 2 - r, as a byte: the left-going first X is R + 3 - r (the carry adds the 1)\n" +
  "vpT:    ${chunk(VPTAB, 32).trim()}\n");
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
        lsr                     ; C = they differ: the x-plane faces (runPFT bit 6 clear) have the vanishing point; clear: the y-plane's
        php
        txa
        bpl hpVp                ; theta >= 0: the table
        eor #$ff                ; theta < 0: k = 256 - uL, vp = 159 - vpT[k] (the table's odd symmetry, about column 79.5)
        tax
        lda vpT+1,x
        sec
        sbc #$9f                ; T - 159 = -vp, as a byte
        sta vpN
        bcs hpVz                ; vp <= 0: left of the screen (or its edge)
        eor #$ff
        adc #$01                ; (C clear) 256 - vpN = vp
        bcc hpVr                ; always
hpVz:   lda #$00
        beq hpVr                ; always
hpVp:   lda vpT,x
        sta vpR
        eor #$ff
        sec
        adc #$00                ; 256 - vp
        sta vpN
        bcc hpVf                ; always (it is 55..176)
hpVr:   sta vpR
hpVf:   plp                     ; C = they differ
        lda #$40
        bcc hpVa
        lda #$00
hpVa:   sta vpAx
\` : ''}        lda #$00                ; explicit: the clears above leave A holding their own fill
        sta nbnd
`);
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
