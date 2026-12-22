#!/usr/bin/env node
// spritesamp.mjs "<rig set>" N -- run the rig (RIG=<rig json>) and at each of N flipWaits after rgGo print omEn (the sprite-enable buffer osFlush copies to $d015) and $d015 itself
import { readFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os'; import { join } from 'path';
import { freePort, launch, LAUNCH_FLAGS, textMonitor } from './vice.mjs';
import { patchRig, rigFiles, parseSet } from './rig.mjs';
const [SET, NS] = process.argv.slice(2), N = +NS;
const json = process.env.RIG ?? 'build/rig.json', SYMS = JSON.parse(readFileSync(rigFiles(json).syms, 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'ssamp-')), disk = join(tmp, 'ss.d64');
patchRig(json, disk, parseSet(SET));
const PORT = await freePort();
launch([...LAUNCH_FLAGS, '-warp', '-remotemonitor', '-remotemonitoraddress', `ip4://127.0.0.1:${PORT}`, '-autostart', disk], { hardCapMs: 900000, label: 'ssamp' });
const mon = await textMonitor(PORT, { replyMs: 600000 }), cmd = mon.cmd, PR = /\(C:\$([0-9a-f]{4})\) $/;
await cmd(`break ${SYMS.rgGo.toString(16)}`);
for (;;) { const o = await cmd('x'); if (parseInt(PR.exec(o)[1], 16) === SYMS.rgGo) break; }
await cmd('delete');
await cmd(`break ${SYMS.flipWait.toString(16)}`);
const rd = async a => parseInt(/:[0-9a-f]{4}\s+([0-9a-f]{2})/i.exec(await cmd(`m ${a.toString(16)} ${a.toString(16)}`))[1], 16);
const out = [];
for (let k = 1; k <= N; k++) { await cmd('x'); out.push(`${(await rd(SYMS.omEn)).toString(16).padStart(2, '0')}/${(await rd(0xd015)).toString(16).padStart(2, '0')}`); }
console.log(out.join(' '));
process.exit(0);
