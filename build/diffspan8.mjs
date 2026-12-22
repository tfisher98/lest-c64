// diffspan8: random spans through the E8 build's interpSpan in the 6502 emulator (memory = build/iray.prg), against the model of what it means:
//   node build/diffspan8.mjs build/iray.prg build/rig-e8.syms.json [N]
import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [prg, symf, Ns] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), b = readFileSync(prg), mem = new Uint8Array(65536); mem.set(b.subarray(2), b[0] | b[1] << 8);
let seed = 777; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
const NEST = [8, 4, 2, 6, 1, 5, 3, 7];
// the line: falls from P0 (eighth a) over dx columns, N eighths; writes m columns toward the low end, the last group whole
const line = (P0, a, dx, N, m) => {
  const n = N >> 3, f = N & 7, q = Math.floor(a * dx / 8), imm = Array(8).fill(n); for (let i = 0; i < f; i++) imm[NEST[i] - 1]++;
  let err = dx - 1 - q, y = 0, k = 7 - ((m - 1) % 8); const out = [];
  for (let i = 0; i < m; i++) { err += imm[k]; while (err >= dx) { err -= dx; y++; } out.push(P0 - y); k = (k + 1) % 8; } return out; };
let bad = 0, N = +(Ns ?? 6000), kinds = { vpR: 0, vpL: 0, plR: 0, plL: 0 };
for (let t = 0; t < N; t++) {
  const L = rnd(150), R = Math.min(159, L + 2 + rnd(rnd(3) === 0 ? 120 : 30)), W = R - L, VL = 40 + rnd(1500), VR = 40 + rnd(1500);
  const hasVp = rnd(3) !== 0, vp = hasVp ? -42 + rnd(244) : 0, axisMatch = hasVp && rnd(5) !== 0;   // vp in -42..201
  const m = Uint8Array.from(mem);
  const setV = (c, V) => { m[S.colH + c] = V >> 3; m[S.colHF + c] = V & 7; };
  for (let c = 0; c < 160; c++) { m[S.colH + c] = 0x55; m[S.colHF + c] = 0; }
  setV(L, VL); setV(R, VR); m[S.spanL] = L; m[S.spanR] = R;
  m[S.faceIdT + R] = 0; m[S.runPFT] = axisMatch ? 0x40 : 0; m[S.vpAx] = hasVp ? 0x40 : 0xff;   // the axis matches when runPFT & 0x40 == vpAx; 0xff never does
  m[S.vpR] = Math.max(vp, 0); m[S.vpN] = (-vp) & 255;
  const cpu = new CPU(m); cpu.pc = S.isSub; cpu.sp = 0xf0; const steps = cpu.run([S.seamSpan], 400000);
  // the model
  const exp = new Array(160).fill(0x55); exp[L] = VL >> 3; exp[R] = VR >> 3; let kind;
  const aL = VL & 7, aR = VR & 7, PL = VL >> 3, PR = VR >> 3;
  let useVp = axisMatch && vp !== R, dir = null, dx = W, Nn;
  if (useVp && vp > R) { dir = 'R'; dx = vp - L; Nn = VL - 4; kind = 'vpR'; }
  else if (useVp && vp < R && (R - vp) > W) { dir = 'L'; dx = R - vp; Nn = VR - 4; kind = 'vpL'; }
  else if (VL >= VR) { dir = 'R'; dx = W; Nn = VL - VR; kind = 'plR'; } else { dir = 'L'; dx = W; Nn = VR - VL; kind = 'plL'; }
  const isVp = kind[0] === 'v', mcols = isVp ? W : W - 1;
  if (dir === 'R') { const o = line(PL, aL, dx, Nn, mcols); for (let i = 0; i < mcols; i++) exp[L + 1 + i] = o[i]; }
  else { const o = line(PR, aR, dx, Nn, mcols); for (let i = 0; i < mcols; i++) exp[R - 1 - i] = o[i]; }
  kinds[kind]++;
  const got = Array.from(m.slice(S.colH, S.colH + 160)), d = []; for (let c = 0; c < 160; c++) if (got[c] !== exp[c] && !(c === R + 1 && 0)) d.push(c + ':' + got[c] + '/' + exp[c]);
  if (d.length) { bad++; if (bad <= 10) console.log('DIFF', kind, 'L', L, 'R', R, 'VL', VL, 'VR', VR, 'vp', vp, 'ax', axisMatch, 'steps', steps, d.slice(0, 8).join(' ')); }
}
console.log('spans', N, 'differing', bad, JSON.stringify(kinds));
