// applySetup8: re-splice build/vp-setup8.txt (genVP8.mjs) into the E8-patched src/build-iray.mjs between its HFPC markers
//   node build/genVP8.mjs && node build/applySetup8.mjs        (patchE8.mjs itself only applies to the source before E8)
import fs from 'fs';
const F = 'src/build-iray.mjs';
let t = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const a = t.indexOf(';@@HFPC-BEGIN\n'), b = t.indexOf(';@@HFPC-END\n') + ';@@HFPC-END\n'.length;
if (a < 0 || b < a) throw new Error('no HFPC block');
t = t.slice(0, a) + fs.readFileSync('build/vp-setup8.txt', 'utf8').replace(/\n$/, '') + '\n' + t.slice(b);
fs.writeFileSync(F, t.replace(/\n/g, '\r\n'));
console.log('ok: HFPC block replaced');
