import fs from 'fs';
let t = fs.readFileSync('build/hvp.mjs', 'utf8');
const a = "run('upstream main (whole pixel)', fillMain);";
if (!t.includes(a)) throw new Error('anchor');
t = t.replace(a, () => `if (process.env.HEAT) { await import('./heat.mjs').then(m => m.heat({ cache, PATHS, fillMain, mk: () => ({
    'main': fillMain,
    'exact': (f, a, b, sd, h) => { for (let i = a; i <= b; i++) h[i] = Math.round(f.ex[i]); },
    'plain': fillAsmVP(lookAsb, false),
    'vp': fillAsmVP(lookAsb),
    'vp+eps': fillAsmVP(lookAsb, true, false, 8) }) })); process.exit(0); }
` + a);
fs.writeFileSync('build/hvp.mjs', t);
