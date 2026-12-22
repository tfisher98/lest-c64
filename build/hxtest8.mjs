// hxtest8: castRay's lookup (from cidx) in the 6502 emulator on a memory dump of the E8 rig, against e8model's hfxBuild/hfxLook
//   node build/hxtest8.mjs DUMP SYMS [N]
import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
import * as M from './hmodel.mjs';
import { hfxBuild, hfxLook } from './e8model.mjs';
const [dump, symf, Ns] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), mem = (() => { const b = readFileSync(dump); if (!dump.endsWith('.prg')) return new Uint8Array(b); const m = new Uint8Array(65536), at = b[0] | b[1] << 8; m.set(b.subarray(2), at); return m; })(), X = hfxBuild();
let seed = 4242; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
const STOP = 0x0300; let bad = 0, N = +(Ns ?? 30000), cyc = 0, mx = 0;
for (let t = 0; t < N; t++) {
  const d = 1 + rnd(24 * 256 - 1), c = rnd(M.NLOG), m = Uint8Array.from(mem);
  m[S.remH] = d >> 8; m[S.remL] = d & 255; m[S.col] = c;
  const cpu = new CPU(m); cpu.pc = S.cidx; cpu.y = c; cpu.x = 0; cpu.sp = 0xf0; cpu.push((STOP - 1) >> 8); cpu.push((STOP - 1) & 255);
  cpu.run([STOP], 5000); cyc += cpu.cycles ?? 0;
  const got = { px: m[S.colH + c], a: m[S.colHF + c], k: m[S.rcpT + c] }, want = hfxLook(X, d, c);
  if (got.px !== want.px || got.a !== want.a || got.k !== want.k) { bad++; if (bad <= 8) console.log('MISMATCH d', d, 'c', c, 'asm', got.px, got.a, got.k, 'model', want.px, want.a, want.k); }
}
console.log('lookups', N, 'differing from the model', bad, cyc ? 'mean cycles ' + (cyc / N).toFixed(1) : '');
