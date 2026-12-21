import fs from 'fs';
let t = fs.readFileSync('build/hvp.mjs', 'utf8');
const rep = (a, b) => { if (!t.includes(a)) throw new Error(a.slice(0, 60)); t = t.replace(a, () => b); };
rep("const bres = (P0, a, dx, Nq, m) => {", "const BR = { clamp: 0, n: 0 };\nconst bres = (P0, a, dx, Nq, m, adj = 0) => {");
rep("let err = dx - 1 - q, y = 0, k = 3 - ((m - 1) & 3);", "let err = dx - 1 - q + Math.round(adj), y = 0, k = 3 - ((m - 1) & 3); BR.n++; if (err < 0 || err > dx - 1) { BR.clamp++; err = Math.max(0, Math.min(dx - 1, err)); }");
rep("const fillAsmVP = (look, useVp = true, fromL = false) => (f, a, b, sd, h) => {", "// eps: 0 none, else the ray's column error (effective - nominal) quantized to 1/eps column ('x' exact); plain also corrects the non-vp lines\nconst fillAsmVP = (look, useVp = true, fromL = false, eps = 0, plain = false) => (f, a, b, sd, h) => {\n  const ee = c => { if (!eps) return 0; const e = EFF[c] - c; return eps === 'x' ? e : Math.round(e * eps) / eps; };");
rep("const o = bres(A.px, A.a, vp - a, VA - 2, W);", "const o = bres(A.px, A.a, vp - a, VA - 2, W, -ee(a) * (VA - 2) / 4);");
rep("const o = bres(A.px, A.a, W, Math.abs(VA - VB), W - 1);", "const o = bres(A.px, A.a, W, Math.abs(VA - VB), W - 1, plain ? -ee(a) * Math.abs(VA - VB) / 4 : 0);");
rep("const o = bres(B.px, B.a, b - vp, VB - 2, W);", "const o = bres(B.px, B.a, b - vp, VB - 2, W, ee(b) * (VB - 2) / 4);");
rep("const o = bres(B.px, B.a, W, VB - VA, W - 1);", "const o = bres(B.px, B.a, W, VB - VA, W - 1, plain ? ee(b) * (VB - VA) / 4 : 0);");
rep("  run('ASM plain only, from the high end', fillAsmVP(look, false));", `  for (const [nm, e, pl] of [['exact', 'x', false], ['1/8', 8, false], ['1/4', 4, false], ['1/2', 2, false], ['exact +plain', 'x', true], ['1/8 +plain', 8, true], ['1/4 +plain', 4, true]]) { BR.clamp = BR.n = 0; run('ASM vp1 + eps ' + nm, fillAsmVP(look, true, false, e, pl)); console.log('      start error clamped: ' + BR.clamp + ' of ' + BR.n); }
  run('ASM plain only, from the high end', fillAsmVP(look, false));`);
fs.writeFileSync('build/hvp.mjs', t);
