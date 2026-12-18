// patchF: the lookup's V bytes are interpSpan's hfCnt / hfM (the assembler will not take two names for one zero-page byte)
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8');
const n0 = (t.match(/\r\n/g) || []).length;
const eq = "${HFLIN ? `hfV     = $d6                   ; HFRAC=3, castRay's lookup: V's low byte (hfCnt's: interpSpan is not running)\r\nhfVh    = $d9                   ;   its high byte (hfM's)\r\n` : ''}";
if (!t.includes(eq)) throw new Error('equates');
t = t.replace(eq, () => '');
let n = 0;
t = t.replace(/\bhfVh\b/g, () => { n++; return 'hfM'; }).replace(/\bhfV\b/g, () => { n++; return 'hfCnt'; });
fs.writeFileSync(F, t);
console.log(n, n0, (t.match(/\r\n/g) || []).length);
