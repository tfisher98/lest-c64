// setupcyc.mjs: cycles of interpSpan's SETUP (isSub to the cascade's first instruction) on random spans, per path, for a rig dump
// node build/setupcyc.mjs DUMP SYMS [N]
import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [dump, symf, Ns] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), mem = new Uint8Array(readFileSync(dump));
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
let seed = 777; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
const stops = [S.isYa1, S.isYa1 + 1, S.isYa4, S.isYd1, S.isYd4];
const tot = {}, cnt = {};
for (let t = 0; t < +(Ns ?? 4000); t++) {
  const L = rnd(140), R = Math.min(159, L + 2 + rnd(rnd(3) === 0 ? 120 : 40)), VL = 8 + rnd(1000), VR = 8 + rnd(1000), vpb = rnd(2) ? 0 : 6 + rnd(244);
  const m = Uint8Array.from(mem); m[S.faceIdT + R] = 0; m[S.runPFT] = 0; m[S.vpA] = vpb; m[S.vpB] = 0;
  m[S.colH + L] = VL >> 2; m[S.colHF + L] = VL & 3; m[S.colH + R] = VR >> 2; m[S.colHF + R] = VR & 3; m[S.spanL] = L; m[S.spanR] = R;
  const cpu = new CPU(m); cpu.pc = S.isSub; cpu.sp = 0xf0; let n = 0, entered = false;
  const stopSet = new Set([S.isYa1, S.isYa1 + 3, S.isYa1 + 7, S.isYa1 + 11, S.isYd1, S.isYd1 + 3, S.isYd1 + 7, S.isYd1 + 11, S.isYa4, S.isYd4]);
  // the cascade slots: stop when pc lands in either loop's slot region
  const lo = Math.min(S.isYa1, S.isYd1), inLoop = pc => (pc >= S.isYa1 && pc < S.isYa1 + 0x20) || (pc >= S.isYd1 && pc < S.isYd1 + 0x20);
  let guard = 0; while (!inLoop(cpu.pc) && guard++ < 2000) { n += cyc(cpu); cpu.step(); }
  const dir = cpu.pc >= S.isYa1 && cpu.pc < S.isYa1 + 0x20 ? 'left ' : 'right', vp = vpb ? 'vp?' : 'novp';
  const key = dir + ' ' + vp; tot[key] = (tot[key] ?? 0) + n; cnt[key] = (cnt[key] ?? 0) + 1;
}
for (const k of Object.keys(tot).sort()) console.log(k.padEnd(12), 'spans', String(cnt[k]).padStart(5), ' mean setup cycles', (tot[k] / cnt[k]).toFixed(1));
const all = Object.values(tot).reduce((a, b) => a + b, 0), c = Object.values(cnt).reduce((a, b) => a + b, 0); console.log('all', c, (all / c).toFixed(1));
