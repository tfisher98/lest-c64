// seamtest: SEAMLOG512's pieces in the 6502 emulator against the integer model of build/seamsim.mjs
//   s2R: R(v) = 512 e + 2 ix + f[ix] for v = 1..24*256-1;  s2Tk: t(|lambda|), from its entry to s2Td (A = t)
//   node build/seamtest.mjs build/iray.prg build/iray.syms.json
import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [dump, symf] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), b = readFileSync(dump), mem = new Uint8Array(65536); mem.set(b.subarray(2), b[0] | b[1] << 8);
const S2U = 2048;
const fT = [...Array(256)].map((_, i) => Math.round(512 * (Math.log2(1 + (i + .5) / 256) - (i + .5) / 256)));
const R512 = v => { const e = 31 - Math.clz32(v); const ix = e >= 8 ? (v >> (e - 8)) & 255 : (v << (8 - e)) & 255; return 512 * e + 2 * ix + fT[ix]; };
const TAB = [...Array(129)].map((_, k) => Math.min(255, Math.round(Math.atan(2 ** (-k / 32)) / (2 * Math.PI) * S2U)));
const DI = [...Array(128)].map((_, k) => TAB[k] - TAB[k + 1]);
const t512 = mu => { let k = mu >> 4, q = mu & 15, n = 0; while (k >= 128) { k -= 32; n++; } if (n >= 8) return 0; return (TAB[k] - Math.round(DI[k] * q / 16)) >> n; };
const STOP = 0x0300; let bad = 0, cyc = 0, n = 0, mx = 0, mn = 1e9;
// the lookup's own f table, as the rig holds it (hLfyT = f + 2 (ix & 7) - bit 2): check the JS fT against it first
for (let i = 0; i < 256; i++) { const g = mem[S.hLfyT + i] - 0, w = fT[i] + 2 * (i & 7) - ((i >> 2) & 1); if (g !== w) { console.log('hLfyT differs from the model at', i, g, w); bad++; } }
for (let v = 1; v < 24 * 256; v += (v < 600 ? 1 : 1)) {
  const m = Uint8Array.from(mem); m[S.sbL] = v & 255; m[S.sbH] = v >> 8;
  const cpu = new CPU(m); cpu.pc = S.s2R; cpu.sp = 0xf0; cpu.push((STOP - 1) >> 8); cpu.push((STOP - 1) & 255);
  cpu.run([STOP], 5000); const got = m[S.saL] | m[S.saH] << 8; n++; cyc += cpu.cycles ?? 0;
  if (got !== R512(v)) { bad++; if (bad <= 8) console.log('s2R MISMATCH v', v, 'asm', got, 'model', R512(v)); }
}
console.log('s2R: values', n, 'differing', bad, cyc ? 'mean cycles ' + (cyc / n).toFixed(1) : '');
let bad2 = 0, n2 = 0, c2 = 0;
for (let mu = 0; mu < 7000; mu++) {
  const m = Uint8Array.from(mem); m[S.saL] = mu & 255; m[S.saH] = mu >> 8;
  const cpu = new CPU(m); cpu.pc = S.s2Tk; cpu.x = 5; cpu.sp = 0xf0; cpu.run([S.s2Td], 5000); n2++; c2 += cpu.cycles ?? 0;
  if (cpu.a !== t512(mu) || cpu.x !== 5) { bad2++; if (bad2 <= 8) console.log('s2Tk MISMATCH mu', mu, 'asm t', cpu.a, 'x', cpu.x, 'model', t512(mu)); }
}
console.log('s2Tk: values', n2, 'differing', bad2, c2 ? 'mean cycles ' + (c2 / n2).toFixed(1) : '');
