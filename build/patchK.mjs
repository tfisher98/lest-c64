// patchK: interpSpan's HFRAC setup, tightened. (1) the exits are repointed to hfDone only by the first split of a span, so a span that is
// not split pays nothing (was ~40 cycles: the saves at entry, hfDone's test and hfOut's restore); (2) the dead dx >= 64 widths are gone
// (hfSplit takes them), the rising and falling lines each have their own error start, a falling one counts a, not 4 - a.
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const rep = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('missing: ' + a.slice(0, 70)); if (t.indexOf(a, i + 1) >= 0) throw new Error('ambiguous: ' + a.slice(0, 70)); t = t.slice(0, i) + b + t.slice(i + a.length); };
const a = t.indexOf(';@@HFIS-BEGIN\n'), e = t.indexOf(';@@HFIS-END\n', a);
if (a < 0 || e < 0) throw new Error('markers');
t = t.slice(0, a) + fs.readFileSync('build/g3-is.txt', 'utf8').replace(/\r\n/g, '\n') + t.slice(e + ';@@HFIS-END\n'.length);
rep("const IS_EXIT = () => HFSPAN ? 'jmp hfDone' : IS_EXIT0();   // HFRAC=2: through the split dispatcher (hfDone)",
    "const IS_EXIT = IS_EXIT0;\n// HFRAC's split points these exits at hfDone for the span it splits (and back): each must be a jmp, so the tail form\nconst HFSITES = ISCASC ? ['isRt', 'isDx', 'isDn'] : ['isRt', 'isDx'];\nif (HFSPAN && !IS_TAIL()) throw new Error('HFRAC span split needs IS_TAIL (the exits are jmp seamSpan, patched)');");
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok');
