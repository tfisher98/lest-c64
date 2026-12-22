// lookcyc.mjs: cycles of castRay height lookup (cidx to its rts) on random (distance, column): node build/lookcyc.mjs PRG SYMS [N]

import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [dump, symf, Ns] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), mem = (() => { const b = readFileSync(dump), m = new Uint8Array(65536); m.set(b.subarray(2), b[0] | b[1] << 8); return m; })();
const cyc = c => { const m = c.m, pc = c.pc, op = m[pc], cc = op & 3, bbb = op >> 2 & 7, aaa = op >> 5;
  const w16 = a => m[a] | m[a + 1] << 8; const cross = (b, i) => ((b + i) & 0xff00) !== (b & 0xff00) ? 1 : 0;
  if (op === 0xa7) return 3; if (op === 0x9c) return 5;
  if (cc === 1) { const st = aaa === 4;
    if (bbb === 0) return 6; if (bbb === 1) return 3; if (bbb === 2) return 2; if (bbb === 3) return 4; if (bbb === 5) return 4;
    if (bbb === 4) { const z = m[pc + 1]; return st ? 6 : 5 + cross(w16(z), c.y); }
    const b = w16(pc + 1), i = bbb === 6 ? c.y : c.x; return st ? 5 : 4 + cross(b, i); }
  if (cc === 2) { if (bbb === 2) return 2; if ([0x8a, 0x9a, 0xaa, 0xba, 0xca, 0xea].includes(op)) return 2;
    if (aaa === 4 || aaa === 5) { if (bbb === 0) return 2; if (bbb === 1) return 3; if (bbb === 3) return 4; if (bbb === 5) return 4; const b = w16(pc + 1); return 4 + (aaa === 5 ? cross(b, c.y) : 0); }
    return bbb === 1 ? 5 : bbb === 5 ? 6 : bbb === 3 ? 6 : 7; }
  if (bbb === 4) { const cond = [!c.n, !!c.n, !c.v, !!c.v, !c.c, !!c.c, !c.z, !!c.z][aaa]; if (!cond) return 2; const o = m[pc + 1], t = (pc + 2 + (o < 128 ? o : o - 256)); return 3 + (((t ^ (pc + 2)) & 0xff00) ? 1 : 0); }
  if (op === 0x4c) return 3; if (op === 0x20 || op === 0x60 || op === 0x40) return 6; if (op === 0x6c) return 5;
  if ([0x48, 0x08].includes(op)) return 3; if ([0x68, 0x28].includes(op)) return 4;
  if (bbb === 0 && !(aaa >= 4) ) return 2; if ([0x18, 0x38, 0x58, 0x78, 0xb8, 0xd8, 0xf8, 0xe8, 0xc8, 0x88, 0xa8, 0x98].includes(op)) return 2;
  if (bbb === 0) return 2; if (bbb === 1) return 3; if (bbb === 3) return 4; if (bbb === 5) return 4; if (bbb === 7) return 4 + cross(w16(pc + 1), c.x); return 2; };
let seed = 99; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
const STOP = 0x0300, byH = {}; let tot = 0, N = +(Ns ?? 20000);
for (let t = 0; t < N; t++) {
  const d = 256 + rnd(23 * 256), c = rnd(160), m = Uint8Array.from(mem); m[S.remH] = d >> 8; m[S.remL] = d & 255; m[S.col] = c;
  const cpu = new CPU(m); cpu.pc = S.cidx; cpu.y = c; cpu.x = 0; cpu.sp = 0xf0; cpu.push((STOP - 1) >> 8); cpu.push((STOP - 1) & 255);
  let n = 0, g = 0; while (cpu.pc !== STOP && g++ < 3000) { n += cyc(cpu); cpu.step(); }
  tot += n; const z = d >> 8 < 2 ? 'remH 1' : d >> 8 < 4 ? '2-3' : d >> 8 < 8 ? '4-7' : d >> 8 < 16 ? '8-15' : '16+'; (byH[z] ??= []).push(n);
}
console.log('mean cycles per lookup', (tot / N).toFixed(1), ' (jsr/rts included: the rts is 6)', Object.entries(byH).map(([k, v]) => k + ' ' + (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)).join('  '));
