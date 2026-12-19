import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [dump, symf, Ls, Rs, VLs, VRs, from, to] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), m = Uint8Array.from(readFileSync(dump));
const L = +Ls, R = +Rs;
for (let c = L + 1; c < R; c++) m[S.colH + c] = 0;
if (VLs !== undefined) { m[S.colH + L] = +VLs >> 2; m[S.colHF + L] = +VLs & 3; }
if (VRs !== undefined) { m[S.colH + R] = +VRs >> 2; m[S.colHF + R] = +VRs & 3; }
m[S.spanL] = L; m[S.spanR] = R;
const cpu = new CPU(m); cpu.pc = S.isSub; cpu.sp = 0xf0;
let n = 0; const rows = [];
cpu.run([S.seamSpan], 50000, c => { const op = m[c.pc]; if (op === 0x9c) { const b = m[c.pc + 1] | m[c.pc + 2] << 8; rows.push(`store col ${c.x + b - S.colH}: Y ${c.y} err(A) ${c.a} C ${c.c}`); } });
console.log(rows.slice(+(from ?? 0), +(to ?? 12)).join('\n'));
