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
// ---- s2Bg .. s2Dn: the column with the error feedback (SEAMLOG512 + feedback) ----
if (S.s2Bg !== undefined && S.s2CF !== undefined) {
  const CTR = 79.5, TANHALF = Math.tan((47 / 2) / 256 * 2 * Math.PI), Q8 = 188;
  const X8 = [...Array(Q8 + 1)].map((_, o) => Math.round(8 * (CTR + Math.tan(o / S2U * 2 * Math.PI) / TANHALF * CTR)));
  for (let o = 0; o <= Q8; o++) if (((mem[S.s2CF + o] + 1) & 255) !== X8[o] >> 3 || mem[S.s2FR + o] !== (X8[o] & 7)) { console.log('x8 table differs at', o); bad2++; }
  let seed = 777; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  let bad3 = 0, n3 = 0, off = 0;
  for (let t = 0; t < 40000; t++) {
    const hi = rnd(8), lo = rnd(256), ssK = rnd(64), hb = rnd(64); const er = [...Array(64)].map(() => rnd(19) - 9);
    const m = Uint8Array.from(mem); m[S.ssK] = ssK; m[S.s2Hb] = hb; for (let i = 0; i < 64; i++) m[S.s2Er + i] = er[i] + 12;
    const cpu = new CPU(m); cpu.pc = S.s2Bg; cpu.a = hi; cpu.y = lo; cpu.sp = 0xf0; cpu.run([S.s2Dn, S.ssOne], 3000); n3++;
    let x8 = null;
    if (hi === 0) { if (lo >= 256 - Q8) x8 = 1272 - X8[256 - lo]; } else if (hi === 1) { if (lo <= Q8) x8 = X8[lo]; }
    if (x8 === null) { off++; if (cpu.pc !== S.ssOne) { bad3++; if (bad3 <= 6) console.log('expected off-screen: hi', hi, 'lo', lo); } continue; }
    const hsh = (ssK + hb) & 63, sum = (x8 + er[hsh] + 4) & 0xffff;
    const col = (((sum & 255) >> 3) | (((sum >> 8) << 5) & 255)) & 255, e = (((col << 3) & 255) - (x8 & 255)) << 24 >> 24, ea = (3 * e) >> 2;
    if (cpu.pc !== S.s2Dn || m[S.ssFH] !== col || m[S.s2Ea] !== ea + 12 || m[S.s2Hx] !== hsh) { bad3++; if (bad3 <= 6) console.log('s2Bg MISMATCH hi', hi, 'lo', lo, 'asm col', m[S.ssFH], 'ea', m[S.s2Ea], 'hx', m[S.s2Hx], 'model col', col, 'ea', ea & 255, 'hx', hsh, 'pc', cpu.pc.toString(16)); }
  }
  console.log('s2Bg: values', n3, '(off-screen', off + ')', 'differing', bad3);
} else console.log('s2Bg/s2X8L not in the labels: this build has no feedback');
