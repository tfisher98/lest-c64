#!/usr/bin/env node
// vpcheck.mjs "<rig set>" K[,K...] -- does the asm draw what the vanishing-point span means? At flipWait of rendered frames K (counted from rgGo),
// read colH, colHF, faceIdT, runPFT, the angle and vpA/vpB, and for every face run compare each column with the line it should be:
//   vanishing point in reach: from the high end through (vp, 0), rounded (the low end's column included);  else the plain line between the ends.
// RIG=<rig json> (a HFRAC=2 HFPC=1 build with the vanishing point).
import { readFileSync, mkdtempSync, existsSync, unlinkSync } from 'fs';
import { tmpdir } from 'os'; import { join } from 'path';
import { freePort, launch, LAUNCH_FLAGS, textMonitor } from './vice.mjs';
import { patchRig, rigFiles, parseSet } from './rig.mjs';
const [SET, KS] = process.argv.slice(2);
const want = new Set(KS.split(',').map(Number)), last = Math.max(...want);
const json = process.env.RIG ?? 'build/rig.json';
const SYMS = JSON.parse(readFileSync(rigFiles(json).syms, 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'vpchk-')), disk = join(tmp, 'vc.d64');
patchRig(json, disk, parseSet(SET));
const PORT = await freePort();
launch([...LAUNCH_FLAGS, '-warp', '-remotemonitor', '-remotemonitoraddress', `ip4://127.0.0.1:${PORT}`, '-autostart', disk], { hardCapMs: 240000, label: 'vpcheck' });
const mon = await textMonitor(PORT), cmd = mon.cmd, PR = /\(C:\$([0-9a-f]{4})\) $/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hex = a => a.toString(16);
const block = async (a, n) => { const f = join(tmp, 'blk.bin'); try { unlinkSync(f); } catch {}
  await cmd(`bsave "${f.split(String.fromCharCode(92)).join('/')}" 0 ${hex(a)} ${hex(a + n - 1)}`);
  for (let t = 0; t < 100 && !existsSync(f); t++) await sleep(20);
  return readFileSync(f); };
const NLOG = 160, CTR = (NLOG - 1) / 2, TANHALF = Math.tan((47 / 2) / 256 * 2 * Math.PI);
await cmd(`break ${SYMS.rgGo.toString(16)}`);
for (;;) { const o = await cmd('x'); if (parseInt(PR.exec(o)[1], 16) === SYMS.rgGo) break; }
await cmd('delete');
await cmd(`break ${SYMS.flipWait.toString(16)}`);
const T = { runs: 0, vpRuns: 0, plainRuns: 0, vpCols: 0, vp0: 0, vp1: 0, vp2: 0, plCols: 0, pl0: 0, pl1: 0, pl2: 0, vbBad: 0, vbChk: 0 };
for (let k = 0; k <= last; k++) {
  await cmd('x');
  if (!want.has(k)) continue;
  const H = await block(SYMS.colH, NLOG), F = await block(SYMS.colHF, NLOG), ID = await block(SYMS.faceIdT, NLOG), PF = await block(SYMS.runPFT, 256);
  const zp = await block(0, 256), paq = (await block(SYMS.paqL, 1))[0] | ((zp[SYMS.paqH] & 3) << 8);
  const vpR = zp[SYMS.vpR], vpN = zp[SYMS.vpN], vpAx = zp[SYMS.vpAx];
  // the model's own vanishing columns from the angle
  const vpOf = base => { let th = (base - paq) % 512; if (th >= 256) th -= 512; if (th < -256) th += 512; if (th < -128 || th > 127) return null;
    return Math.round(CTR + Math.tan(th / 1024 * 2 * Math.PI) / TANHALF * CTR); };
  const e0 = vpOf(0), e256 = vpOf(256), expAx = e0 !== null ? 0x40 : 0, expVp = e0 !== null ? e0 : e256;
  T.vbChk++; if (expVp === null || vpAx !== expAx || vpR !== Math.max(expVp, 0) || vpN !== ((-expVp) & 255)) { T.vbBad++; console.log(`frame ${k}: paq ${paq} vpAx ${vpAx} vpR ${vpR} vpN ${vpN} expected ${expAx} ${Math.max(expVp, 0)} ${(-expVp) & 255}`); }
  const nb = zp[SYMS.nbnd], BN = await block(SYMS.bndT, Math.max(nb, 1)), starts = [0, ...Array.from(BN).slice(0, nb)];
  for (let si = 0; si < starts.length; si++) { const a = starts[si], b = (si + 1 < starts.length ? starts[si + 1] : NLOG) - 1; if (b < a) continue;
    if (process.env.DUMP) console.log(`  run ${a}..${b} id ${ID[a]} axis ${(PF[ID[a]] >> 6) & 1} PF ${PF[ID[a]].toString(16)} V ${4 * H[a] + F[a]} .. ${4 * H[b] + F[b]}  vpAx ${vpAx} vpR ${vpR} vpN ${vpN}`);
    if (b - a >= 2) { T.runs++;
      const V = c => 4 * H[c] + F[c], axis = (PF[ID[a]] >> 6) & 1, vp = (PF[ID[a]] & 0x40) === vpAx ? (vpR > 0 ? vpR : -vpN) : null;
      const hiEnd = V(a) >= V(b) ? a : b, loEnd = hiEnd === a ? b : a;
      const useVp = vp !== null && (vp - hiEnd) * (loEnd - hiEnd) > 0 && Math.abs(vp - hiEnd) > Math.abs(loEnd - hiEnd);
      const lo = useVp ? (hiEnd === a ? a + 1 : a) : a + 1, hi = useVp ? (hiEnd === a ? b : b - 1) : b - 1;   // the columns the loop wrote
      const cols = [];
      for (let c = Math.min(a, b) + 1; c < b; c++) cols.push(c);
      if (useVp) { T.vpRuns++; const c2 = loEnd; if (!cols.includes(c2)) cols.push(c2); } else T.plainRuns++;
      for (const c of cols) {
        let ex;
        if (useVp) ex = Math.round(((V(hiEnd) - 2) / 4) * (vp - c) / (vp - hiEnd));
        else ex = Math.round((V(a) - 2) / 4 + ((V(b) - V(a)) / 4) * (c - a) / (b - a));
        const d = Math.abs(H[c] - ex), s = useVp ? 'vp' : 'pl';
        T[s + 'Cols']++; T[s + (d > 2 ? 2 : d)]++;
        if (d > 1 && T[s + '2'] < 3) console.log('  ctx', Array.from({length: b - a + 7}, (_, i) => a - 3 + i).map(q => q + ':' + H[q] + '/' + F[q] + '#' + ID[q]).join(' '));
        if (d > 1 && T[s + '2'] < 8) console.log(`frame ${k} run ${a}..${b} ${useVp ? 'VP ' + vp : 'plain'} col ${c}: colH ${H[c]} expected ${ex} (hi V ${V(hiEnd)}, lo V ${V(loEnd)}, hiEnd ${hiEnd})`);
      } }
  }
}
console.log(JSON.stringify(T));
console.log(`vanishing-point spans: ${T.vpRuns} runs, ${T.vpCols} columns: exact ${(100 * T.vp0 / T.vpCols).toFixed(1)}%  off by 1 ${(100 * T.vp1 / T.vpCols).toFixed(2)}%  off by 2+ ${(100 * T.vp2 / T.vpCols).toFixed(2)}%`);
console.log(`plain spans: ${T.plainRuns} runs, ${T.plCols} columns: exact ${(100 * T.pl0 / T.plCols).toFixed(1)}%  off by 1 ${(100 * T.pl1 / T.plCols).toFixed(2)}%  off by 2+ ${(100 * T.pl2 / T.plCols).toFixed(2)}%`);
mon.close(); process.exit(0);
