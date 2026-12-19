import { readFileSync } from 'fs';
import { CPU } from '../tools/emu6502.mjs';
const [dump, symf, Ls, Rs, VLs, VRs] = process.argv.slice(2);
const S = JSON.parse(readFileSync(symf, 'utf8')), mem = Uint8Array.from(readFileSync(dump));
const L = +Ls, R = +Rs, m = mem;
for (let c = L + 1; c < R; c++) m[S.colH + c] = 0;
if (VLs !== undefined) { m[S.colH + L] = +VLs >> 2; m[S.colHF + L] = +VLs & 3; }
if (VRs !== undefined) { m[S.colH + R] = +VRs >> 2; m[S.colHF + R] = +VRs & 3; }
m[S.spanL] = L; m[S.spanR] = R;
const cpu = new CPU(m); cpu.pc = S.isSub; cpu.sp = 0xf0;
const jd = S.hpJd, ja = S.hpJa;
cpu.run([ja, jd], 5000);
const z = n => m[S[n]];
console.log('stopped at', cpu.pc === ja ? 'hpJa (left-going)' : 'hpJd (right-going)', ' A(err)', cpu.a, 'X', cpu.x, 'Y', cpu.y);
console.log('zp: dxv', z('dxv'), 'hpN', z('hpN'), 'hpF', z('hpF'), 'hpR', z('hpR'), 'hpB', z('hpB'), 'errv', z('errv'), 'hcur', z('hcur'), 'hpV', z('hpV'), 'vpA', z('vpA'), 'vpB', z('vpB'));
const d = cpu.pc === ja ? 'a' : 'd';
console.log('imm Y1..4', [1, 2, 3, 4].map(k => m[S['isY' + d + k] + 1]), ' X1..4', [1, 2, 3, 4].map(k => m[S['isX' + d + k] + 1]), ' hpc2..4', m[S.hpc2], m[S.hpc3], m[S.hpc4], ' bound CF', m[S['isCF' + d] + 1], 'CS', m[S['isCS' + d] + 1], ' jmp lo', m[S['hpJ' + d] + 1].toString(16), 'isY1', (S['isY' + d + '1'] & 255).toString(16));
