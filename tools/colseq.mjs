#!/usr/bin/env node
// colseq.mjs "<rig set>" N OUT.json -- colH and colHF (160 columns each), the span delimiters and the angle, at flipWait of each of the first N rendered frames.
// RIG=<rig json>. For finding which columns flicker and why.
import { readFileSync, writeFileSync, mkdtempSync, existsSync, unlinkSync } from 'fs';
import { tmpdir } from 'os'; import { join } from 'path';
import { freePort, launch, LAUNCH_FLAGS, textMonitor } from './vice.mjs';
import { patchRig, rigFiles, parseSet } from './rig.mjs';
const [SET, NS, OUT] = process.argv.slice(2), N = +NS;
const json = process.env.RIG ?? 'build/rig.json';
const SYMS = JSON.parse(readFileSync(rigFiles(json).syms, 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'colseq-')), disk = join(tmp, 'cs.d64');
patchRig(json, disk, parseSet(SET));
const PORT = await freePort();
launch([...LAUNCH_FLAGS, '-warp', '-remotemonitor', '-remotemonitoraddress', `ip4://127.0.0.1:${PORT}`, '-autostart', disk], { hardCapMs: 400000, label: 'colseq' });
const mon = await textMonitor(PORT), cmd = mon.cmd, PR = /\(C:\$([0-9a-f]{4})\) $/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hex = a => a.toString(16);
const block = async (a, n) => { const f = join(tmp, 'blk.bin'); try { unlinkSync(f); } catch {}
  await cmd(`bsave "${f.split(String.fromCharCode(92)).join('/')}" 0 ${hex(a)} ${hex(a + n - 1)}`);
  for (let t = 0; t < 100 && !existsSync(f); t++) await sleep(20);
  return readFileSync(f); };
await cmd(`break ${SYMS.rgGo.toString(16)}`);
for (;;) { const o = await cmd('x'); if (parseInt(PR.exec(o)[1], 16) === SYMS.rgGo) break; }
await cmd('delete');
await cmd(`break ${SYMS.flipWait.toString(16)}`);
const frames = [];
for (let k = 0; k < N; k++) {
  await cmd('x');
  const H = await block(SYMS.colH, 160), F = await block(SYMS.colHF, 160), zp = await block(0, 256), ID = await block(SYMS.faceIdT, 160);
  const nb = zp[SYMS.nbnd], BN = nb ? await block(SYMS.bndT, nb) : Buffer.alloc(0);
  frames.push({ k, h: [...H], f: [...F], id: [...ID], bnd: [...BN], vpR: zp[SYMS.vpR], vpN: zp[SYMS.vpN], vpAx: zp[SYMS.vpAx], px: [zp[0x00], zp[0x01], zp[0x02], zp[0x03]] });
}
writeFileSync(OUT, JSON.stringify(frames));
mon.close(); process.exit(0);
