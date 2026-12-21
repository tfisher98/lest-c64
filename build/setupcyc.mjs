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
const stops = [S.isYd1, S.isYd1 + 1, S.isYd4, S.isYa1, S.isYa4];
const H = k => S[k];
const REG = S.hpLt ? [['prologue (select, vp tests)', S.isSub, S.hpLt], ['L: dvp test', S.hpLt, S.hpLv], ['L: vp body', S.hpLv, S.hpCh], ['chain (which end is high)', S.hpCh, S.hpRh], ['R: plain body', S.hpRh, S.hpTa], ['R: patch n / pattern', S.hpTa, S.hpQa], ['R: q block', S.hpQa, S.hpQae], ['R: start error + regs + jmp', S.hpQae, S.hpRv],
  ['R: vp body', S.hpRv, S.hpLw], ['L: chain2 + plain body', S.hpLw, S.hpTd], ['L: patch n / pattern', S.hpTd, S.hpQd], ['L: q block', S.hpQd, S.hpQde], ['L: start error + regs + jmp', S.hpQde, S.hpQde + 0x20]] : [];
const reg = {}; const regOf = pc => { for (const r of REG) if (pc >= r[1] && pc < r[2]) return r[0]; return 'other'; };
const tot = {}, cnt = {};
for (let t = 0; t < +(Ns ?? 4000); t++) {
  const L = rnd(140), R = Math.min(159, L + 2 + rnd(rnd(3) === 0 ? 120 : 40)), VL = 8 + rnd(1000), VR = 8 + rnd(1000), vpb = rnd(2) ? 0 : 6 + rnd(244);
  const m = Uint8Array.from(mem); m[S.faceIdT + R] = 0; m[S.runPFT] = 0; if (S.vpR !== undefined) { const vp = vpb ? vpb - 48 : 0; m[S.vpAx] = vpb ? 0 : 0x40; m[S.vpR] = Math.max(vp, 0); m[S.vpN] = (-vp) & 255; } else { m[S.vpA] = vpb; m[S.vpB] = 0; }
  m[S.colH + L] = VL >> 2; m[S.colHF + L] = VL & 3; m[S.colH + R] = VR >> 2; m[S.colHF + R] = VR & 3; m[S.spanL] = L; m[S.spanR] = R;
  const cpu = new CPU(m); cpu.pc = S.isSub; cpu.sp = 0xf0; let n = 0, entered = false;
  const stopSet = new Set([S.isYd1, S.isYd1 + 3, S.isYd1 + 7, S.isYd1 + 11, S.isYa1, S.isYa1 + 3, S.isYa1 + 7, S.isYa1 + 11, S.isYd4, S.isYa4]);
  // the cascade slots: stop when pc lands in either loop's slot region
  const lo = Math.min(S.isYd1, S.isYa1), inLoop = pc => (pc >= S.isYd1 && pc < S.isYd1 + 0x20) || (pc >= S.isYa1 && pc < S.isYa1 + 0x20);
  let guard = 0; const mine = {}; while (!inLoop(cpu.pc) && guard++ < 2000) { const c1 = cyc(cpu), r = regOf(cpu.pc); mine[r] = (mine[r] ?? 0) + c1; n += c1; cpu.step(); } for (const [r, v] of Object.entries(mine)) reg[r] = (reg[r] ?? 0) + v;
  const dir = cpu.pc >= S.isYd1 && cpu.pc < S.isYd1 + 0x20 ? 'left ' : 'right', vp = vpb ? 'vp?' : 'novp';
  const key = dir + ' ' + vp; tot[key] = (tot[key] ?? 0) + n; cnt[key] = (cnt[key] ?? 0) + 1;
}
for (const k of Object.keys(tot).sort()) console.log(k.padEnd(12), 'spans', String(cnt[k]).padStart(5), ' mean setup cycles', (tot[k] / cnt[k]).toFixed(1));
const all = Object.values(tot).reduce((a, b) => a + b, 0), c = Object.values(cnt).reduce((a, b) => a + b, 0); console.log('all', c, (all / c).toFixed(1));

console.log('--- mean cycles per span, by region (visited or not; over all ' + c + ' spans)'); for (const r of REG.map(x => x[0]).concat('other')) if (reg[r]) console.log(r.padEnd(32), (reg[r] / c).toFixed(1).padStart(6), (100 * reg[r] / all).toFixed(1).padStart(5) + '%');
