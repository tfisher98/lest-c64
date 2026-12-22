#!/usr/bin/env node
// cornersamp.mjs "<rig set>" OUT.json N [STEP] -- run the rig (RIG=<rig json>) and, at every STEP-th rendered frame after rgGo up to N, keep what the
// corner test needs: colH/colHF/faceIdT per column, the face boundaries (pvBnd, pvN), runPFT, and the seam marks (seamT). Used with mode=spin: one session, a whole turn of poses.
import { readFileSync, writeFileSync, mkdtempSync, existsSync, unlinkSync } from 'fs';
import { tmpdir } from 'os'; import { join } from 'path';
import { freePort, launch, LAUNCH_FLAGS, textMonitor } from './vice.mjs';
import { patchRig, rigFiles, parseSet } from './rig.mjs';
const [SET, OUT, NS, STS] = process.argv.slice(2), N = +NS, STEP = +(STS ?? 1);
const json = process.env.RIG ?? 'build/rig.json', SYMS = JSON.parse(readFileSync(rigFiles(json).syms, 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'csamp-')), disk = join(tmp, 'cs.d64');
patchRig(json, disk, parseSet(SET));
const PORT = await freePort();
launch([...LAUNCH_FLAGS, '-warp', '-remotemonitor', '-remotemonitoraddress', `ip4://127.0.0.1:${PORT}`, '-autostart', disk], { hardCapMs: 900000, label: 'csamp' });
const mon = await textMonitor(PORT, { replyMs: 600000 }), cmd = mon.cmd, PR = /\(C:\$([0-9a-f]{4})\) $/;
await cmd(`break ${SYMS.rgGo.toString(16)}`);
for (;;) { const o = await cmd('x'); if (parseInt(PR.exec(o)[1], 16) === SYMS.rgGo) break; }
await cmd('delete');
await cmd(`break ${SYMS.flipWait.toString(16)}`);
const f = join(tmp, 'm.bin').split(String.fromCharCode(92)).join('/');
const names = ['colH', 'colHF', 'faceIdT', 'pvBnd', 'pvN', 'seamT', 'runPFT', 'rayOffQS', 'paqL', 'paqH'];
const frames = [];
for (let k = 1; k <= N; k++) {
  await cmd('x');
  if (k % STEP) continue;
  if (existsSync(f)) unlinkSync(f);
  await cmd(`bsave "${f}" 0 0 ffff`);
  for (let t = 0; t < 400 && !existsSync(f); t++) await new Promise(r => setTimeout(r, 25));
  await new Promise(r => setTimeout(r, 40));
  const m = readFileSync(f), g = (n, len) => SYMS[n] === undefined ? Array(len).fill(0) : Array.from(m.subarray(SYMS[n], SYMS[n] + len));
  frames.push({ k, px: m[2] | m[3] << 8, py: m[4] | m[5] << 8, pa: m[6], colH: g('colH', 160), colHF: g('colHF', 160), faceIdT: g('faceIdT', 160), pvN: m[SYMS.pvN],
    pvBnd: g('pvBnd', 64), seamT: g('seamT', 40), runPFT: g('runPFT', 128), rayOffQS: g('rayOffQS', 160), paqL: m[SYMS.paqL], paqH: m[SYMS.paqH] });
}
writeFileSync(OUT, JSON.stringify(frames));
console.log('saved', OUT, frames.length, 'frames');
process.exit(0);
