// emurun.mjs: run interpSpan from a memory dump on a given span: node build/emurun.mjs DUMP.bin RIG.syms.json L R [VL VR]  (V = 4*colH + colHF at the ends)
import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [dump, symf, Ls, Rs, VLs, VRs] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), mem = new Uint8Array(readFileSync(dump));
const L = +Ls, R = +Rs;
export const runSpan = (mem, S, L, R, VL, VR, opt = {}) => {
  const m = Uint8Array.from(mem);
  for (let c = L + 1; c < R; c++) { m[S.colH + c] = 0; }
  if (VL !== undefined) { m[S.colH + L] = VL >> 2; m[S.colHF + L] = VL & 3; }
  if (VR !== undefined) { m[S.colH + R] = VR >> 2; m[S.colHF + R] = VR & 3; }
  m[S.spanL] = L; m[S.spanR] = R;
  if (opt.vpA !== undefined) m[S.vpA] = opt.vpA; if (opt.vpB !== undefined) m[S.vpB] = opt.vpB;
  const cpu = new CPU(m); cpu.pc = S.isSub; cpu.sp = 0xf0;
  const steps = cpu.run([S.seamSpan], 200000, opt.trace);
  return { out: Array.from(m.slice(S.colH, S.colH + 160)), steps, m };
};
if (process.argv[1].endsWith('emurun.mjs')) {
  const r = runSpan(mem, S, L, R, VLs !== undefined ? +VLs : undefined, VRs !== undefined ? +VRs : undefined);
  const h = r.out, o = []; let s = L; for (let c = L + 1; c <= R + 1; c++) if (c > R || h[c] !== h[s]) { o.push(s + (c - 1 > s ? '-' + (c - 1) : '') + ':' + h[s]); s = c; }
  console.log('steps', r.steps, ' ', o.join(' '));
}
