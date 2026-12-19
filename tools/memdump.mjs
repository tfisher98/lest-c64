#!/usr/bin/env node
// memdump.mjs "<rig set>" K OUT.bin -- the whole 64K (the CPU's view) at flipWait of rendered frame K (counted from rgGo). RIG=<rig json>.
import { readFileSync, mkdtempSync, existsSync, unlinkSync, copyFileSync } from 'fs';
import { tmpdir } from 'os'; import { join } from 'path';
import { freePort, launch, LAUNCH_FLAGS, textMonitor } from './vice.mjs';
import { patchRig, rigFiles, parseSet } from './rig.mjs';
const [SET, KS, OUT] = process.argv.slice(2), K = +KS;
const json = process.env.RIG ?? 'build/rig.json';
const SYMS = JSON.parse(readFileSync(rigFiles(json).syms, 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'memd-')), disk = join(tmp, 'm.d64');
patchRig(json, disk, parseSet(SET));
const PORT = await freePort();
launch([...LAUNCH_FLAGS, '-warp', '-remotemonitor', '-remotemonitoraddress', `ip4://127.0.0.1:${PORT}`, '-autostart', disk], { hardCapMs: 200000, label: 'memdump' });
const mon = await textMonitor(PORT), cmd = mon.cmd, PR = /\(C:\$([0-9a-f]{4})\) $/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
await cmd(`break ${SYMS.rgGo.toString(16)}`);
for (;;) { const o = await cmd('x'); if (parseInt(PR.exec(o)[1], 16) === SYMS.rgGo) break; }
await cmd('delete');
await cmd(`break ${SYMS.flipWait.toString(16)}`);
for (let k = 0; k <= K; k++) await cmd('x');
const f = join(tmp, 'all.bin');
await cmd(`bsave "${f.split(String.fromCharCode(92)).join('/')}" 0 0 ffff`);
for (let t = 0; t < 200 && !existsSync(f); t++) await sleep(50);
await sleep(300);
copyFileSync(f, OUT);
mon.close(); process.exit(0);
