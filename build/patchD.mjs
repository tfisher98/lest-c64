// patchD: HFRAC=3, the linear-adjustment lookup (build/hlin.mjs model A): k4 = KB[row] + T[5y mod 160 + G[m]] - cofN[c],
// V = 542 - k4 + e4(k4) with e4 from the 7.1 ecur table on 8.1 arguments (sum of neighbours for the quarter).
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };

// ---- flags ----
rep("const HFRAC = process.env.HFRAC === '1' || process.env.HFRAC === '2';\nconst HFSPAN = process.env.HFRAC === '2';",
    "const HFRAC = ['1', '2', '3'].includes(process.env.HFRAC);\nconst HFLIN = process.env.HFRAC === '3';             // 3: the linear-adjustment lookup (hfLinBuild), with HFRAC=2's span\nconst HFSPAN = process.env.HFRAC === '2' || HFLIN;");

// ---- the builder: tables and the guard ----
rep("let HL, HF = null;\nfor (let S = 60; ; S -= 0.05) { HL = hBuild(S); if (HL.top <= 255 && (!HFRAC || hfBuild(S).top <= 255)) break; }\nif (HFRAC) {",
String.raw`// ---- HFRAC=3 (2026-12-18): the lookup as a linear part and adjustments (build/hlin.mjs is the model) ----
//   y = the row (the piecewise-linear log, 32 rows an octave), z = 1.25 y is 40 steps an octave = S, so k = z + adj + a - cos:
//   k4 (quarters of k) = KB[y] + T[ix] - cofN[c],  ix = 5 y mod 160 (5 y below row 32) + G[m]   (m = the 3 bits below the row)
//   T[ix] = ix + adj, the log's curve over the piecewise line, the same in every octave; rows 0-31 have a table of their own
//   KB[y] = 160 * octave + a.   Then h = 135 - k + ecur(k), ecur = h + k - 135, a byte at 8.1 arguments (7.1 values):
//   V = h4 + 2 = 542 - k4 + e4, e4 = 2 E2[idx] (k4 even, idx = k4 >> 1) or E2[idx] + E2[idx+1].
const hfLinBuild = () => {
  const S = 40, ecur = k => 254 * 2 ** (-k / S) + k - 135;
  const cofN = hCos.map(v => Math.round(4 * S * Math.log2(1 / v)));
  const G = [...Array(8)].map((_, m) => (m + (m >> 2)) >> 1);
  const rm = [...Array(HROWS)].map((_, y) => y < 32 ? 5 * y : 5 * (y % 32));
  const TH0 = [...Array(160)].map((_, i) => i + Math.round(4 * 40 * (Math.log2(1 + (i + .5) / 160) - (i + .5) / 160)));
  const TL = [...Array(160)].map((_, i) => { const y = (i + .5) / 4 / 1.25; return Math.max(41, Math.min(255, Math.round(4 * S * (Math.log2(Math.max(y, .5)) - H_SAT)))); });
  const E2 = [...Array(520)].map((_, i) => Math.max(0, Math.min(255, Math.round(2 * ecur(i / 2)))));
  const kb = a4 => [...Array(HROWS)].map((_, y) => y < 32 ? 0 : 160 * (y >> 5) + a4);
  const k4of = (a4, y, m, c) => { const ix = rm[y] + G[m]; return kb(a4)[y] + (y < 32 ? TL[ix] : TH0[ix]) - cofN[c]; };
  // a4 so the signed k error is zero over the distances the game uses (log-uniform, away from the clamps)
  let a4 = Math.round(4 * (S * (5 - H_SAT) - 40)), s = 0, n = 0;
  for (let c = 0; c < NLOG; c += 3) for (let H = 1; H < 24; H++) for (let Lo = 0; Lo < 256; Lo += 7) {
    const sh = HZSHIFT(H), y = HZBASE[H] | (Lo >> sh), m = (Lo >> (sh - 3)) & 7, d = H * 256 + Lo;
    const kt = 4 * S * (Math.log2(d / 8) - H_SAT + Math.log2(hCos[c])); if (kt < 8 || kt > 900) continue;
    s += kt - k4of(a4, y, m, c); n++;
  }
  a4 += Math.round(s / n);
  const KB = kb(a4);
  return { S, a4, cofN, G, rm, TH: TH0, TL, E2, KBL: KB.map(v => v & 255), KBH: KB.map(v => v >> 8),
    // what castRay does: { px, a } = colH, colHF  (V clamped as the asm cannot: it does not need to, see the guard)
    look: (y, m, c) => { const k4 = k4of(a4, y, m, c); if (k4 < 0 || k4 > 1000) return { k4, px: -1, a: 0 };
      const idx = k4 >> 1, e4 = (k4 & 1) ? E2[idx] + E2[idx + 1] : 2 * E2[idx], V = 542 - k4 + e4; return { k4, px: V >> 2, a: V & 3 }; } };
};
let HL, HF = null, HFL = null;
for (let S = 60; ; S -= 0.05) { HL = hBuild(S); if (HL.top <= 255 && (!HFRAC || HFLIN || hfBuild(S).top <= 255)) break; }
if (HFLIN) {
  if (!HZ5) throw new Error('HFRAC needs HZ5 (the fold is five zones)');
  HFL = hfLinBuild();
  let worst = 0, sum = 0, sg = 0, n = 0;
  for (let d = 1; d < 24 * 256; d++) {
    const H = d >> 8, Lo = d & 255, sh = HZSHIFT(H), y = HZBASE[H] | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
    for (let c = 0; c < NLOG; c++) {
      const r = HFL.look(y, m, c), ex = 2816 * 8 / (d * hCos[c]);
      if (r.px < 0) throw new Error('HFRAC=3: k4 = ' + r.k4 + ' at d ' + d + ', column ' + c + ' -- off the tables');
      if (r.px > 254) { if (ex < 250) throw new Error('HFRAC=3: px ' + r.px + ' at d ' + d + ' c ' + c); continue; }
      const got = (4 * r.px + r.a - 2) / 4, e = Math.abs(Math.min(100, got) - Math.min(100, ex)); sum += e; sg += Math.min(100, got) - Math.min(100, ex); n++; worst = Math.max(worst, e);
    }
  }
  console.log('HFRAC=3: a4 ' + HFL.a4 + ', worst ' + worst.toFixed(2) + 'px / mean |err| ' + (sum / n).toFixed(3) + ' signed ' + (sg / n).toFixed(3) + ' vs exact (capped at 100)');
}
if (HFRAC && !HFLIN) {`);

// ---- zero page ----
rep("hfM     = $d9                   ;   the midpoint column\n` : ''}",
    "hfM     = $d9                   ;   the midpoint column\n${HFLIN ? `hfV     = $d6                   ; HFRAC=3, castRay's lookup: V's low byte (hfCnt's: interpSpan is not running)\nhfVh    = $d9                   ;   its high byte (hfM's)\n` : ''}` : ''}");

// ---- emission ----
rep("${HFRAC ? `hLogKT: ${chunk(HF.kI, 32).trim()}",
    "${HFLIN ? `hfRmT:  ${chunk(HFL.rm, 32).trim()}\nhfKBL:  ${chunk(HFL.KBL, 32).trim()}\nhfKBH:  ${chunk(HFL.KBH, 32).trim()}\nhfTL:   ${chunk(HFL.TL, 32).trim()}\nhfTH:   ${chunk(HFL.TH, 32).trim()}\nhfGT:   ${chunk(HFL.G, 32).trim()}\nhfE:    ${chunk(HFL.E2, 32).trim()}\n` : ''}${HFRAC && !HFLIN ? `hLogKT: ${chunk(HF.kI, 32).trim()}");
rep("${HFRAC ? `hCofIT: !byte ${HF.cI.join(',')}",
    "${HFLIN ? `hfCofNT: !byte ${HFL.cofN.join(',')}\n` : ''}${HFRAC && !HFLIN ? `hCofIT: !byte ${HF.cI.join(',')}");
rep("    ...(HFRAC ? { hLogKT: 256,",
    "    ...(HFLIN ? { hfRmT: { within: HROWS }, hfKBL: { within: HROWS }, hfKBH: { within: HROWS }, hfTL: { within: 160 }, hfTH: { within: 160 }, hfGT: { within: 8 }, hfE: 256, hfCofNT: { within: NLOG } } : {}),\n    ...(HFRAC && !HFLIN ? { hLogKT: 256,");

// ---- the lookup ----
const a = t.indexOf("hzLg:   lda hLogT,x             ; the row's log distance, parked for pivOne\n        sta rcpT,y\n        lda mT3");
const e = t.indexOf("        rts\n;@@HFHZ-END", a);
if (a < 0 || e < 0) throw new Error('lookup markers');
const old = t.slice(a, e + "        rts\n".length);
const page = p => `        bne hlP1
        bcs hlO0
        lda hfE,x
        asl
        sta hfA
        lda #$00
        rol
        jmp hlSm
hlO0:   lda hfE,x
        clc
        adc hfE+1,x
        sta hfA
        lda #$00
        rol
        jmp hlSm
hlP1:   bcs hlO1
        lda hfE+256,x
        asl
        sta hfA
        lda #$00
        rol
        jmp hlSm
hlO1:   lda hfE+256,x
        clc
        adc hfE+257,x
        sta hfA
        lda #$00
        rol
`;
const neu = `hzLg:   lda hLogT,x             ; the row's log distance, parked for pivOne
        sta rcpT,y
        ; ---- HFRAC=3 (see hfLinBuild): k4 = KB[row] + T[5 y mod 160 + G[m]] - cofN[col], the quarters of k ----
        lda mT3
        and #$07                ; m, the bits below the row
        tay
        lda hfGT,y              ; G[m]: what they are worth in quarters of z (z = 1.25 y)
        clc
        adc hfRmT,x             ; + 5 y mod 160 (5 y below row 32): the place in the octave
        tay
        cpx #32
        bcs hlLt
        lda hfTL,y              ; rows 0-31: k itself
        bcc hlAd                ; always
hlLt:   lda hfTH,y              ; the octave's curve: the place + adj
hlAd:   clc
        adc hfKBL,x             ; + 160 * the octave + a
        sta hfA
        lda hfKBH,x
        adc #$00
        sta hfB
        ldy col
        lda hfA
        sec
        sbc hfCofNT,y           ; - the column's cos
        sta hfA
        lda hfB
        sbc #$00
        sta hfB                 ; k4, 0..~980 (the tables see to its not going below 0)
        lda #$1e
        sec
        sbc hfA
        sta hfV
        lda #$02
        sbc hfB
        sta hfVh                ; V = 542 - k4 + e4, V = h4 + 2: quarter pixels, rounded
        lda hfB
        lsr                     ; idx = k4 >> 1 (9 bits), its top bit now in hfB
        sta hfB
        lda hfA
        ror                     ; A = idx low, C = the odd quarter
        tax
        lda hfB
${page()}hlSm:   sta hfB                 ; e4 = 2 E2[idx], or E2[idx] + E2[idx+1] for the odd quarter: 9 bits
        lda hfV
        clc
        adc hfA
        sta hfV
        lda hfVh
        adc hfB
        sta hfVh
        lda hfV
        and #$03
        sta colHF,y             ; the quarter pixel below colH
        lsr hfVh
        ror hfV
        lsr hfVh
        ror hfV                 ; V >> 2
        lda hfV
        sta colH,y
        rts
`;
t = t.slice(0, a) + "${HFLIN ? `" + neu + "` : `" + old + "`}" + t.slice(e + "        rts\n".length);
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
