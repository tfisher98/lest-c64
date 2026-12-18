import fs from 'fs';
let t = fs.readFileSync('hlin.mjs','utf8').split('\n');
const i = t.findIndex(l=>l.startsWith('const CANDS2'));
fs.writeFileSync('hlin-lib.tmp.mjs', t.slice(0,i).join('\n')+'\nexport {buildLin,linK4,calibrate,SL,H_SAT};\n');
