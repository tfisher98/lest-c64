// hxtest.mjs: run castRay's height lookup (from cidx) in the 6502 emulator on a memory dump of a HFRAC=4 rig, against the builder's model (hfxBuild/hfxLook)
//   node build/hxtest.mjs DUMP SYMS [N]
import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
import * as M from './hmodel.mjs';
const hCos = M.hCos, NLOG = M.NLOG;
const nBASE = i => i < 2 ? i * 32 : i < 4 ? 64 + (i - 2) * 16 : i < 8 ? 96 + (i - 4) * 8 : i < 16 ? 128 + (i - 8) * 4 : 160 + (i - 16) * 2;
const nSHIFT = i => i < 2 ? 3 : i < 4 ? 4 : i < 8 ? 5 : i < 16 ? 6 : 7;
const HROWS = 176;
export const hfxBuild = (delta = -0.5, tc = .3) => {
  const cosMax = Math.max(...hCos.map(v => Math.round(256 * Math.log2(1 / v))));
  const cosC = hCos.map(v => cosMax - Math.round(256 * Math.log2(1 / v)));
  const T8 = [...Array(256)].map((_, i) => Math.min(255, Math.round(256 * Math.log2(1 + (i + tc) / 256))));
  const Cst = -1536;
  const eOf = y => y < 16 ? 6 : y < 32 ? 7 : 8 + ((y - 32) >> 5);
  const KB = [...Array(HROWS)].map((_, y) => (256 * eOf(y) + Cst) / 8);
  const ixb = [...Array(24)].map((_, H) => H < 2 ? 0 : H < 4 ? (H & 1) << 7 : H < 8 ? (H & 3) << 6 : H < 16 ? (H & 7) << 5 : (H & 15) << 4);
  const E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.max(1, Math.min(254, 22528 * 2 ** (-(8 * k - cosMax - Cst + delta) / 256)))));
  const dI = [...Array(256)].map((_, k) => E4[k] - E4[k + 1]);
  const NDI = Math.max(...dI) + 1;
  const dq = [...Array(NDI * 8)].map((_, i) => Math.max(0, 18 - Math.round((i >> 3) * (i & 7) / 8)));
  return { kI: KB, fy: T8, cof8: cosC, ixb, eHi: E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo: E4.slice(0, 256).map(v => v & 3), dI8: dI.map(d => d * 8), dq };
};
export const hfxLook = (X, d, c) => {
  const H = d >> 8, Lo = d & 255; let y, ix;
  if (H === 0) { y = Lo >> 3; ix = Lo >= 128 ? (Lo << 1) & 255 : Lo >= 64 ? (Lo << 2) & 255 : 0; }
  else { const a = Lo >> (nSHIFT(H) - 3); ix = a | X.ixb[H]; y = nBASE(H) | (a >> 3); }
  const G = X.fy[ix] + X.cof8[c], k = X.kI[y] + (G >> 3), q = G & 7;
  const A = X.eLo[k] + X.dq[X.dI8[k] + q]; return { k, px: X.eHi[k] + (A >> 2), a: A & 3 };
};
if (process.argv[1].endsWith('hxtest.mjs')) {
  const [dump, symf, Ns] = process.argv.slice(2);
  const S = JSON.parse(readFileSync(symf, 'utf8')), mem = new Uint8Array(readFileSync(dump)), X = hfxBuild();
  let seed = 4242; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const STOP = 0x0300; let bad = 0, N = +(Ns ?? 20000), cyc = 0;
  for (let t = 0; t < N; t++) {
    const d = 1 + rnd(24 * 256 - 1), c = rnd(NLOG), m = Uint8Array.from(mem);
    m[S.remH] = d >> 8; m[S.remL] = d & 255; m[S.col] = c;
    const cpu = new CPU(m); cpu.pc = S.cidx; cpu.y = c; cpu.x = 0; cpu.sp = 0xf0; cpu.push((STOP - 1) >> 8); cpu.push((STOP - 1) & 255);
    cpu.run([STOP], 5000);
    const got = { px: m[S.colH + c], a: m[S.colHF + c] }, want = hfxLook(X, d, c);
    if (got.px !== want.px || got.a !== want.a) { bad++; if (bad <= 8) console.log('MISMATCH d', d, 'c', c, 'asm', got.px, got.a, 'model', want.px, want.a); }
  }
  console.log('lookups', N, 'differing from the model', bad);
}
