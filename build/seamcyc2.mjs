// seamcyc: cycles of SEAMLOG512's pieces (s2R, s2Tk..s2Td) on the boundary samples build/seam-samples.txt (|L|, D from build/seamsim.mjs asm mode, DUMP=...)
//   node build/seamcyc.mjs build/iray.prg build/iray.syms.json
import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [dump, symf] = process.argv.slice(2);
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
const fT = [...Array(256)].map((_, i) => Math.round(512 * (Math.log2(1 + (i + .5) / 256) - (i + .5) / 256)));
const R512 = v => { const e = 31 - Math.clz32(v); const ix = e >= 8 ? (v >> (e - 8)) & 255 : (v << (8 - e)) & 255; return 512 * e + 2 * ix + fT[ix]; };
const STOP = 0x0300;
const run = (pc, setup, stopAt, ra, ry) => { const m = Uint8Array.from(mem); setup(m); const cpu = new CPU(m); cpu.pc = pc; cpu.sp = 0xf0; cpu.x = 5; if (ra !== undefined) { cpu.a = ra; cpu.y = ry; } cpu.push((STOP - 1) >> 8); cpu.push((STOP - 1) & 255);
  let n = 0, g = 0; while (cpu.pc !== STOP && cpu.pc !== stopAt && g++ < 4000) { n += cyc(cpu); cpu.step(); } return n; };

const S2 = S; let tot = 0, n = 0; let seed = 5; const rnd = k => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % k; };
for (let q = 0; q < 4000; q++) { const o = rnd(377) - 188, w = (o + 256) & 2047, hi = w >> 8, lo = w & 255; if (!((hi === 0 && lo >= 68) || (hi === 1 && lo <= 188))) continue;
  tot += run(S2.s2Bg, m => { m[S2.ssK] = rnd(64); m[S2.s2Hb] = rnd(64); }, S2.s2Dn, hi, lo); n++; }
console.log('s2Bg..s2Dn mean cycles', (tot / n).toFixed(1), 'over', n);
