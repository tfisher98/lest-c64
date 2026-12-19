#!/usr/bin/env node
// disasm.mjs "<rig set>" FROM TO [FROM TO ...] -- the monitor's disassembly of ranges (labels or hex) after rgGo, RIG=<rig json>
import { readFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os'; import { join } from 'path';
import { freePort, launch, LAUNCH_FLAGS, textMonitor } from './vice.mjs';
import { patchRig, rigFiles, parseSet } from './rig.mjs';
const [SET, ...R] = process.argv.slice(2);
const json = process.env.RIG ?? 'build/rig.json';
const SYMS = JSON.parse(readFileSync(rigFiles(json).syms, 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'dis-')), disk = join(tmp, 'd.d64');
patchRig(json, disk, parseSet(SET));
const PORT = await freePort();
launch([...LAUNCH_FLAGS, '-warp', '-remotemonitor', '-remotemonitoraddress', `ip4://127.0.0.1:${PORT}`, '-autostart', disk], { hardCapMs: 120000, label: 'disasm' });
const mon = await textMonitor(PORT), cmd = mon.cmd, PR = /\(C:\$([0-9a-f]{4})\) $/;
await cmd(`break ${SYMS.rgGo.toString(16)}`);
for (;;) { const o = await cmd('x'); if (parseInt(PR.exec(o)[1], 16) === SYMS.rgGo) break; }
const ad = s => (s in SYMS ? SYMS[s] : parseInt(s, 16)).toString(16);
for (let i = 0; i < R.length; i += 2) { console.log(`--- ${R[i]}..${R[i + 1]}`); console.log(await cmd(`d ${ad(R[i])} ${ad(R[i + 1])}`)); }
mon.close(); process.exit(0);
