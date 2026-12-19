// patchPC: HFPC=1 -- the integer Bresenham loop, the quarter pixels in the patches (build/pc-setup.txt is its setup)
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rd = f => fs.readFileSync('build/' + f, 'utf8').replace(/\n$/, '');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 80)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 80)); t = t.slice(0, i) + b + t.slice(i + a.length); };

// 1. the flag
rep("const HFSPAN = process.env.HFRAC === '2' || HFLIN;",
    "const HFSPAN = process.env.HFRAC === '2' || HFLIN;\nconst HFPC = process.env.HFRAC === '2' && process.env.HFPC === '1';   // HFRAC=2: the integer loop, the quarter pixels in its patches (see HFPC's setup in interpSpan)");
// 2. ISCASC required; the pattern tables
rep("const ISCASC = SHYCOL && process.env.ISCASC !== '0';",
`const ISCASC = SHYCOL && process.env.ISCASC !== '0';
if (HFPC && !ISCASC) throw new Error('HFPC needs ISCASC (its cascades are where the patterns go)');
// HFPC's tables. hpTT[m*4 + d] = m * d (the start error's low part). hpPAT[(r*4 + s)*4 + f]: the carry pattern of the four column slots,
// bit k-1 = slot k adds n + 1, when the first group is entered with r+1 columns left in it and the error's quarter bits are s (before its first
// column) and the step's are f: slot k's bits are u + (k-1) f with u = s + (r+1) f, and it carries when they pass 4.
const HP = { tt: [], pat: [] };
for (let m = 0; m < 5; m++) for (let d = 0; d < 4; d++) HP.tt.push(m * d);
for (let r = 0; r < 4; r++) for (let s = 0; s < 4; s++) for (let f = 0; f < 4; f++) {
  let u = (s + (r + 1) * f) & 3, mask = 0;
  for (let k = 0; k < 4; k++) { if (u + f >= 4) mask |= 1 << k; u = (u + f) & 3; }
  HP.pat.push(mask);
}`);
// 2b. the 9th-bit handlers (shared by every build): entered only by a bcs (the adc's carry, or their own loop), so C is already set
rep("const ispanHi = (id, step) => `ish${id}:  sec\n        sbc dxv", "const ispanHi = (id, step) => `ish${id}:  sbc dxv                 ; (entered by a bcs: carry set)");
// 3. stores: colHs + k
rep("const stoK = k => `        !byte $9c,<colH+${k},>colH+${k}   ; = \"sty colH+${k},x\" (SHY, undocumented -- see STY_COLH_X)`;",
    "const stoK = k => { const c = HFPC ? 'colHs' : 'colH'; return `        !byte $9c,<${c}+${k},>${c}+${k}   ; = \"sty ${c}+${k},x\" (SHY, undocumented -- see STY_COLH_X)`; };");
// 4. the cascades: the slow one's next-column adds, the bottoms' exit
rep("        jmp ${tail}             ; fewer than four left: the rolled tail`;",
    "${HFPC ? `        ${IS_EXIT()}            ; (HFPC: the last group is whole, so this is the end of the span)` : `        jmp ${tail}             ; fewer than four left: the rolled tail`}`;");
rep("` + (k < 4 ? `        adc dyv\n        bcs ish${d}${k + 1}",
    "` + (k < 4 ? `        adc ${HFPC ? 'hpc' + (k + 1) : 'dyv'}\n        bcs ish${d}${k + 1}");
// 5. the rolled tails and the old patching are for the old setup
rep("isRt:   ${IS_EXIT()}            ; (interpSpan's early out lands here too: an exit in its reach)\n; interpSpan's ascending rolled tail",
    "isRt:   ${IS_EXIT()}            ; (interpSpan's early out lands here too: an exit in its reach)\n;@@NOPC-BEGIN\n; interpSpan's ascending rolled tail");
rep("        bcs isAsb           ; always\n\n; ===== interpolate colH linearly across a same-face span [spanL,spanR] (Bresenham) =====\n;@@HFIS-BEGIN",
    "        bcs isAsb           ; always\n;@@NOPC-END\n\n; ===== interpolate colH linearly across a same-face span [spanL,spanR] (Bresenham) =====\n" + rd('pc-setup.txt').replace(/\n/g, '\n').replace(/\r/g, '') + "\n;@@HFIS-BEGIN");
rep("${ISCASC ? `        ; ISCASC: the bounds test is at the bottom of each cascade, against spanR - 4 patched",
    "${ISCASC ? `;@@NOPC-BEGIN\n        ; ISCASC: the bounds test is at the bottom of each cascade, against spanR - 4 patched");
rep("        jmp isCFd               ; --- descending ---\nisHdE:",
    "        jmp isCFd               ; --- descending ---\n;@@NOPC-END\nisHdE:");
rep("${iscLoop('a', 'iny', 'isA1')}\n; the descending rolled tail, ahead of its loop: nothing falls in (the ascending code above ends in a\n; jmp), and it exits to the rts just in front of it\nisDx:   ${IS_EXIT()}\nisD1:",
    "${iscLoop('a', 'iny', 'isA1')}\n; the descending rolled tail, ahead of its loop: nothing falls in (the ascending code above ends in a\n; jmp), and it exits to the rts just in front of it\nisDx:   ${IS_EXIT()}\n;@@NOPC-BEGIN\nisD1:");
rep("        bcs isDsb           ; always\n${iscLoop('d', 'dey', 'isD1')}\n` : `",
    "        bcs isDsb           ; always\n;@@NOPC-END\n${iscLoop('d', 'dey', 'isD1')}\n` : `");
// 6. the markers
rep(String.raw`asm = asm.replace(/^;@@(HFIS|OLDIS)-BEGIN\n([\s\S]*?)^;@@\1-END\n/gm, (_, nm, body) => (nm === 'HFIS') === HFSPAN ? body : '');`,
    String.raw`asm = asm.replace(/^;@@(HFIS|OLDIS|HFPC)-BEGIN\n([\s\S]*?)^;@@\1-END\n/gm, (_, nm, body) => (nm === 'HFPC' ? HFPC : nm === 'HFIS' ? HFSPAN && !HFPC : !HFSPAN) ? body : '');` + '\n' +
    String.raw`asm = asm.replace(/^;@@NOPC-BEGIN\n([\s\S]*?)^;@@NOPC-END\n/gm, (_, body) => HFPC ? '' : body);`);
// 7. zero page, tables, colH
rep(rd('pc-zp-old.txt') + String.fromCharCode(10), rd('pc-zp-new.txt') + String.fromCharCode(10));
rep("hDqT:   ${chunk(HF.dq, 32).trim()}\n` : ''}",
    "hDqT:   ${chunk(HF.dq, 32).trim()}\n` : ''}${HFPC ? `hpEntA: !byte <isYa4,<isYa3,<isYa2,<isYa1\nhpEntD: !byte <isYd4,<isYd3,<isYd2,<isYd1\n` : ''}");
rep("colH    = ${hx16(COLH_AT)}${SHYCOL ? '                 ; SHYCOL: the page with H+1 = $ff (see ispanSto)' : ''}",
    "${HFPC ? `colHs   = ${hx16(COLH_AT)}                 ; HFPC: the page with H+1 = $ff; the stores are colHs+k,x and colH is 4 above, so X never goes below 0\ncolH    = ${hx16(COLH_AT + 4)}` : `colH    = ${hx16(COLH_AT)}${SHYCOL ? '                 ; SHYCOL: the page with H+1 = $ff (see ispanSto)' : ''}`}");
rep("...(SHYCOL ? [['COLH', COLH_AT, COLH_AT + COLH_N]] : []),", "...(SHYCOL ? [['COLH', COLH_AT, COLH_AT + COLH_N + (HFPC ? 4 : 0)]] : []),");
rep("e.at >= r.labels.isA1 && e.at < r.labels.isDn", "e.at >= (HFPC ? r.labels.isFTa : r.labels.isA1) && e.at < r.labels.isDn");
rep("&& n !== 'colH');", "&& n !== 'colH' && n !== 'colHs');");
rep("  // interpSpan's per-column bodies (ISCASC's two cascades and the 9th-bit handlers between them) are",
    "  // HFPC enters the first group by patching the low byte of a jmp: the four slots a direction can start in must share a page\n" +
    "  if (HFPC) for (const d of ['a', 'd']) { const hs = [1, 2, 3, 4].map(k => r.labels['isY' + d + k] >> 8); if (new Set(hs).size !== 1) throw new Error('HFPC: isY' + d + '1..4 span pages ' + hs.join(',') + ' (the entry patches only the low byte)'); }\n" +
    "  // interpSpan's per-column bodies (ISCASC's two cascades and the 9th-bit handlers between them) are");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
