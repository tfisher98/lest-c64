// patchE: my ecur table is hlE (interpSpan already has an hfE label); the other HFRAC=3 tables follow the same prefix
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8');
const n0 = (t.match(/\r\n/g) || []).length;
const n = [];
const sub = (re, to) => { t = t.replace(re, (...m) => { n.push(m[0]); return to(m); }); };
sub(/hfE(,x|\+\d+,x)/g, m => 'hlE' + m[1]);
sub(/hfE:    \$\{chunk\(HFL\.E2/g, () => 'hlE:    ${chunk(HFL.E2');
sub(/hfE: 256, hfCofNT/g, () => 'hlE: 256, hlCofNT');
for (const a of ['RmT', 'KBL', 'KBH', 'TL', 'TH', 'GT', 'CofNT']) t = t.replace(new RegExp('\\bhf' + a + '\\b', 'g'), () => { n.push('hf' + a); return 'hl' + a; });
fs.writeFileSync(F, t);
console.log(n.length, n0, (t.match(/\r\n/g) || []).length);
