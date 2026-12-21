// hvp.mjs -- the vanishing-point span: interpolate from the HIGH end of a same-face run toward the wall's vanishing point
// (the column where its height reaches 0, known from the angle alone), against the line between the two ends.
//   node build/hvp.mjs            (from the repo root)
import * as M from './hmodel.mjs';
import { PATHS } from './paths.mjs';
const NLOG = M.NLOG, hCos = M.hCos, CTR = M.CTR, TANHALF = M.TANHALF;
const nBASE = i => i < 2 ? i * 32 : i < 4 ? 64 + (i - 2) * 16 : i < 8 ? 96 + (i - 4) * 8 : i < 16 ? 128 + (i - 8) * 4 : 160 + (i - 16) * 2;
const nSHIFT = i => i < 2 ? 3 : i < 4 ? 4 : i < 8 ? 5 : i < 16 ? 6 : 7;
const H_SAT = Math.log2(2816 / 254), SL = 40;
const hExact = k => 254 * 2 ** (-k / SL);
// ---- the as-built lookup (hlinQ's LIN D, RES 8) ----
const buildQ = (RES, shift) => { const T = { RES, a4: 85 }, N = 32 * RES;
  T.cofN = hCos.map(v => Math.round(4 * SL * Math.log2(1 / v)));
  T.TH = [...Array(N)].map((_, ix) => { const t = (ix + .5) / N; return Math.round(160 * t + 160 * (Math.log2(1 + t) - t) + shift); });
  T.TL = [...Array(N)].map((_, i) => Math.max(41, Math.min(255, Math.round(4 * SL * (Math.log2((i + .5) * (32 / N)) - H_SAT)))));
  T.E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.min(254, hExact(k)))); T.DI = T.E4.map((v, k) => v - (T.E4[k + 1] ?? v)); return T; };
const kQ = (T, d, c) => { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7, ix = ((y & 31) * T.RES) + (m * T.RES >> 3);
  return y < 32 ? T.TL[ix] - T.cofN[c] : 160 * (y >> 5) + T.TH[ix] + T.a4 - T.cofN[c]; };
const lookQ = T => (d, c) => { const k4 = Math.max(0, kQ(T, d, c)), kI = k4 >> 2, kq = k4 & 3, V = T.E4[kI] + 2 - Math.round(T.DI[kI] * kq / 4);
  return { px: Math.max(1, Math.min(254, V >> 2)), a: V & 3 }; };
const signedPx = look => { let s = 0, n = 0;
  for (let c = 0; c < NLOG; c += 2) for (let u = 0; u < 400; u++) { const hh = 6 * (100 / 6) ** (u / 399), d = Math.round(2816 * 8 / (hh * hCos[c]));
    if (d < 256 || d >= 24 * 256) continue; const L = look(d, c); s += (4 * L.px + L.a - 2) / 4 - 2816 * 8 / (d * hCos[c]); n++; } return s / n; };
let best = null; for (let sh = -3; sh <= 3; sh += 0.05) { const T = buildQ(8, sh), e = Math.abs(signedPx(lookQ(T))); if (!best || e < best.e) best = { e, T }; }
const lookAsb = lookQ(best.T);
// the perfect quarter-pixel lookup of the cast distance (V = 4h + 2)
const lookPerf = (d, c) => { const V = Math.max(4, Math.min(1019, Math.round(4 * 2816 * 8 / (d * hCos[c])) + 2)); return { px: V >> 2, a: V & 3 }; };

// ---- frames: the cast distances (integer DDA, as the engine), the runs with their wall axis, the exact heights (float cast) ----
const levels = {};
const castFrames = (p, poses) => { const L = levels[p.id + (p.mirror ? 'm' : '')] ??= M.loadLevel(p.id, !!p.mirror); const frames = [];
  for (let s of poses) { if (p.mirror) s = { px16: L.W * 256 - s.px16, py16: s.py16, paq: (512 - s.paq) & 1023 }; const face = [], d = [], side = [], ex = [];
    for (let c = 0; c < NLOG; c++) { const r = M.castInt(L, s.px16, s.py16, s.paq + M.rayOffQ[c]);
      face.push(r ? L.runId(r.cx, r.cy, r.side) : 'none'); side.push(r.side); d.push(Math.min(24 * 256 - 1, Math.max(1, r.d256)));
      const camX = (c - CTR) / CTR * TANHALF, f = M.cast(L, s.px16 / 256, s.py16 / 256, s.paq / 1024 * 2 * Math.PI + Math.atan(camX));
      ex.push(f ? 88 / (f.d * hCos[c]) : 0); }
    const runs = []; for (let a = 0; a < NLOG;) { let b = a; while (b + 1 < NLOG && face[b + 1] === face[a]) b++; runs.push([a, b, side[a]]); a = b + 1; }
    frames.push({ d, runs, ex, paq: s.paq }); }
  return frames; };
const synth = p => { const a = (p.pa + p.turn) / 256 * 2 * Math.PI, out = [];
  for (let t = 0; t < p.bench; t++) out.push({ px16: Math.round(p.x * 256 + t * p.step * 4 * Math.cos(a)), py16: Math.round(p.y * 256 + t * p.step * 4 * Math.sin(a)), paq: p.pa * 4 });
  return out; };
if (process.env.MIR) { const o = PATHS.slice(); PATHS.push(...o.map(p => ({ ...p, mirror: true }))); console.log('paths:', o.length, '+ their mirror images'); }
if (process.env.SYM) {   // twins: every strafe path also run the OTHER way from the same start and heading (kept if both stay 0.3 clear of walls)
  const clearPath = p => { const L = levels[p.id] ??= M.loadLevel(p.id); return synth(p).every(s => { const x = s.px16 / 256, y = s.py16 / 256;
    for (const dx of [-.3, 0, .3]) for (const dy of [-.3, 0, .3]) if (L.wall(Math.floor(x + dx), Math.floor(y + dy))) return false; return true; }); };
  const out = [];
  for (const p of PATHS.slice()) { if (p.move === 'fwd') continue; const q = { ...p, move: p.move === 'left' ? 'right' : 'left', turn: -p.turn };
    if (clearPath(p) && clearPath(q)) { out.push(p, q); } }
  PATHS.splice(0, PATHS.length, ...out); console.log('twinned strafe paths:', out.length, '(', out.filter(p => p.move === 'left').length, 'left,', out.filter(p => p.move === 'right').length, 'right )'); }
const cache = PATHS.map(p => castFrames(p, synth(p)));

// the wall's vanishing column (float): the ray parallel to the wall. Walls on sides 0,1 run along y (angle 256 mod 512), sides 2,3 along x.
const vpCol = (paq, side) => { let th = ((side < 2 ? 256 : 0) - paq) % 512; if (th >= 256) th -= 512; if (th < -256) th += 512;
  const camX = Math.tan(th / 1024 * 2 * Math.PI); return CTR + camX / TANHALF * CTR; };

const ST = { cols: 0, bad: 0, abs: 0, sq: 0, vpRuns: 0, runs: 0, incon: 0, inconSum: 0 };
const resetST = () => { for (const k in ST) ST[k] = 0; };
// score a run's interior columns against the exact height
const score = (f, a, b, h) => { for (let i = a + 1; i < b; i++) { const e = f.ex[i]; if (e > 100.4) continue; ST.cols++; const err = h[i] - e; ST.abs += Math.abs(err); ST.sq += err * err; if (h[i] !== Math.round(e)) ST.bad++; } };
const evalPath = (frames, fill) => {
  const prev = new Int32Array(520).fill(-1), cur = new Int32Array(520), len = new Int32Array(520), h = new Array(160), top = new Array(160);
  let n = 0, first = true;
  for (const f of frames) {
    for (const [a, b, sd] of f.runs) { fill(f, a, b, sd, h); if (b - a >= 2) score(f, a, b, h); }
    for (let c = 0; c < 160; c++) top[c] = 100 - Math.min(h[c], 100);
    for (let tc = 0; tc < 40; tc++) for (let r = 0; r < 13; r++) { let sig = 0;
      for (let j = 0; j < 4; j++) { let v = 8 * r + 8 - top[tc * 4 + j]; v = v < 0 ? 0 : v > 8 ? 8 : v; sig = sig * 9 + v; }
      const i = tc * 13 + r;
      if (first) { cur[i] = sig; len[i] = 1; } else if (sig === cur[i]) len[i]++; else { if (prev[i] === sig && len[i] <= 8) n++; prev[i] = cur[i]; cur[i] = sig; len[i] = 1; } }
    first = false; }
  return 2 * n; };

// the cast column's EFFECTIVE position: the rounded ray angle lands between columns
const EFF = [...Array(NLOG)].map((_, c) => CTR + Math.tan(M.rayOffQ[c] / 1024 * 2 * Math.PI) / TANHALF * CTR);
// ---- the schemes ----
// ends: the real line between the two quarter-pixel ends (hA, hB in pixels: (V-2)/4), rounded
const fillEnds = look => (f, a, b, sd, h) => { const A = look(f.d[a], a), B = look(f.d[b], b), hA = (4 * A.px + A.a - 2) / 4, hB = (4 * B.px + B.a - 2) / 4;
  for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(hA + (hB - hA) * (i - a) / (b - a)); };
const fillEndsEff = look => (f, a, b, sd, h) => { const A = look(f.d[a], a), B = look(f.d[b], b), hA = (4 * A.px + A.a - 2) / 4, hB = (4 * B.px + B.a - 2) / 4;
  for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(hA + (hB - hA) * (i - EFF[a]) / (EFF[b] - EFF[a])); };
// vp: from the HIGH end through (vp, 0) when the vp is within [lo, hi] columns and beyond the low end; else the ends line.
// vres: the vp column kept to 1/vres of a column (0 = exact)
const fillVP = (look, lo, hi, vres, fromLow = false, ovr = false, eff = false) => (f, a, b, sd, h) => {
  const A = look(f.d[a], a), B = look(f.d[b], b), hA = (4 * A.px + A.a - 2) / 4, hB = (4 * B.px + B.a - 2) / 4;
  ST.runs++;
  let v = vpCol(f.paq, sd); if (vres) v = Math.round(v * vres) / vres;
  const hiEnd = hA >= hB ? a : b, loEnd = hiEnd === a ? b : a, hE = Math.max(hA, hB), hLo = Math.min(hA, hB);
  const ok = b - a >= 2 && v >= lo && v <= hi && (v - hiEnd) * (loEnd - hiEnd) > 0 && Math.abs(v - hiEnd) > Math.abs(loEnd - hiEnd) && Math.abs(v - hiEnd) <= (globalThis.DXMAX ?? 1e9);
  if (ok) {
    ST.vpRuns++;
    const s = fromLow ? loEnd : hiEnd, o = fromLow ? hiEnd : loEnd, hS = fromLow ? hLo : hE, hO = fromLow ? hE : hLo;
    const pred = hS * (v - o) / (v - s); ST.incon += Math.abs(pred - hO) > 0.5 ? 1 : 0; ST.inconSum += Math.abs(pred - hO);
    const se = eff ? EFF[s] : s; for (let i = a; i <= b; i++) h[i] = Math.round(hS * (v - i) / (v - se)); h[s] = Math.round(hS); h[o] = ovr ? Math.round(hS * (v - o) / (v - se)) : Math.round(hO);
  } else for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(hA + (hB - hA) * (i - a) / (b - a));
};
// the shipped spans: stage C (quarter pixel, midpoint split) and upstream main (whole pixel, dx/2 start)
const fillStageC = look => (f, a, b, sd, h) => {
  const A = look(f.d[a], a), B = look(f.d[b], b);
  const span = (l, r, Pl, al, Pr, ar) => { h[l] = Pl; h[r] = Pr; const dx = r - l; if (dx < 2) return;
    if (dx >= 64) { const m = l + (dx >> 1), sP = Pl + Pr, t = ((al + ar) >> 1) + 2 * (sP & 1), pm = (sP >> 1) + (t >> 2), am = t & 3; span(l, m, Pl, al, pm, am); span(m, r, pm, am, Pr, ar); return; }
    const da = ar - al, dP = Pr - Pl, neg = dP < 0 || (dP === 0 && da < 0), dy = Math.abs(dP), N = (4 * dy + (neg ? -da : da)) & 255;
    let err = (neg ? 4 - al : al) * dx - (neg ? 1 : 0), hh = Pl, T = 4 * dx;
    if (dy >= 64) { const base = dx >> 2; err = (neg ? 4 - al : al) * base - (neg ? 1 : 0); for (let i = 1; i < dx; i++) { err += dy; while (err >= dx) { err -= dx; hh += neg ? -1 : 1; } h[l + i] = hh; } return; }
    for (let i = 1; i < dx; i++) { err += N; while (err >= T) { err -= T; hh += neg ? -1 : 1; } h[l + i] = hh; } };
  if (a === b) { h[a] = A.px; return; } span(a, b, A.px, A.a, B.px, B.a); };
const fillMain = (f, a, b, sd, h) => { const hA = M.heightNew(f.d[a], a), hB = M.heightNew(f.d[b], b); h[a] = hA; h[b] = hB; const dx = b - a;
  if (dx >= 2) { const dy = Math.abs(hB - hA), sgn = hB >= hA ? 1 : -1; let err = dx >> 1, cur = hA; for (let i = a + 1; i < b; i++) { err += dy; while (err >= dx) { err -= dx; cur += sgn; } h[i] = cur; } } };

// ---- the asm as built (vp1): integer start error, the entry slot, the quarter-bit pattern, the direction choice ----
const thOf = (paq, side) => { let th = ((side < 2 ? 256 : 0) - paq) % 512; if (th >= 256) th -= 512; if (th < -256) th += 512; return th; };
const BR = { clamp: 0, n: 0 };
const bres = (P0, a, dx, Nq, m, adj = 0) => {   // m columns FALLING from the start end (height P0, quarter a): returns their heights
  const n = Nq >> 2, f = Nq & 3, q = a === 0 ? 0 : a === 1 ? dx >> 2 : a === 2 ? dx >> 1 : dx - ((dx + 3) >> 2);
  let err = dx - 1 - q + Math.round(adj), y = 0, k = 3 - ((m - 1) & 3); BR.n++; if (err < 0 || err > dx - 1) { BR.clamp++; if (!process.env.NOCLAMP) err = Math.max(0, Math.min(dx - 1, err)); }
  const imm = [n, n, n, n]; if (process.env.LUMP) imm[3] += f; else if (f === 1) imm[3]++; else if (f === 2) { imm[1]++; imm[3]++; } else if (f === 3) { imm[1]++; imm[2]++; imm[3]++; }
  const out = [];
  for (let i = 0; i < m; i++) { err += imm[k]; while (err >= dx) { err -= dx; y++; } out.push(P0 - y); k = (k + 1) & 3; }
  return out; };
// eps: 0 none, else the ray's column error (effective - nominal) quantized to 1/eps column ('x' exact); plain also corrects the non-vp lines
const fillAsmVP = (look, useVp = true, fromL = false, eps = 0, plain = false, geo = false) => (f, a, b, sd, h) => {
  const ee = c => { if (!eps) return 0; const e = EFF[c] - c; return eps === 'x' ? e : Math.round(e * eps) / eps; };
  const A = look(f.d[a], a), B = look(f.d[b], b); h[a] = A.px; h[b] = B.px; const W = b - a; if (W < 2) return;
  const VA = 4 * A.px + A.a, VB = 4 * B.px + B.a, th = thOf(f.paq, sd);
  let vb = useVp && th >= -128 && th <= 127 ? Math.max(1, Math.min(255, Math.round(CTR + Math.tan(th / 1024 * 2 * Math.PI) / TANHALF * CTR) + 48)) : 0; if (process.env.VPMIN && vb - 48 < +process.env.VPMIN) vb = 0; if (process.env.VPMAX && vb - 48 > +process.env.VPMAX) vb = 0; const vp = vb - 48;
  const right = geo && vb && vp > b ? true : geo && vb && vp < a ? false : fromL || VA >= VB;   // geo: the vanishing point's side picks the direction      // L is the high end: fall to the right
  if (right) {
    if (vb && vp >= 0 && vp - a > W) { const o = bres(A.px, A.a, vp - a, VA - 2, W, -ee(a) * (VA - 2) / 4); for (let i = 0; i < W; i++) h[a + 1 + i] = o[i]; return; }
    const o = bres(A.px, A.a, W, Math.abs(VA - VB), W - 1, plain ? -ee(a) * Math.abs(VA - VB) / 4 : 0); for (let i = 0; i < W - 1; i++) h[a + 1 + i] = o[i];
  } else {
    if (vb && b - vp > W) { const o = bres(B.px, B.a, b - vp, VB - 2, W, ee(b) * (VB - 2) / 4); for (let i = 0; i < W; i++) h[b - 1 - i] = o[i]; return; }
    const o = bres(B.px, B.a, W, VB - VA, W - 1, plain ? ee(b) * (VB - VA) / 4 : 0); for (let i = 0; i < W - 1; i++) h[b - 1 - i] = o[i];
  } };

// pc4: always from L, going right; rising lines start at q, falling at dx - 1 - q
const fillPC4 = look => (f, a, b, sd, h) => {
  const A = look(f.d[a], a), B = look(f.d[b], b); h[a] = A.px; h[b] = B.px; const W = b - a; if (W < 2) return;
  const VA = 4 * A.px + A.a, VB = 4 * B.px + B.a, fall = VA >= VB, Nq = Math.abs(VA - VB), n = Nq >> 2, ff = Nq & 3, dx = W, aa = A.a;
  const q = aa === 0 ? 0 : aa === 1 ? dx >> 2 : aa === 2 ? dx >> 1 : dx - ((dx + 3) >> 2);
  let err = fall ? dx - 1 - q : q, y = 0, k = 3 - ((W - 2) & 3);
  const imm = [n, n, n, n]; if (ff === 1) imm[3]++; else if (ff === 2) { imm[1]++; imm[3]++; } else if (ff === 3) { imm[1]++; imm[2]++; imm[3]++; }
  for (let i = 1; i < W; i++) { err += imm[k]; while (err >= dx) { err -= dx; y++; } h[a + i] = A.px + (fall ? -y : y); k = (k + 1) & 3; } };
const half = PATHS.map(p => p.half);
const run = (name, fill) => { if (process.env.TOP && name.startsWith(process.env.TOP)) { resetST(); const pp = cache.map((fr, i) => [evalPath(fr, fill), i]).sort((a, b) => b[0] - a[0]); console.log("  top paths for " + name + ":", pp.slice(0, 8).map(([v, i]) => v + " (" + PATHS[i].move + " L" + PATHS[i].id + " #" + i + " pair " + (i ^ 1) + ")").join(", "), "; paths:", pp.length, " sum of the rest", pp.slice(8).reduce((s, x) => s + x[0], 0)); } resetST(); const per = cache.map(fr => evalPath(fr, fill)), tot = per.reduce((s, v) => s + v, 0);
  const half = PATHS.map(p => p.half), A = per.reduce((s, v, i) => s + (half[i] === 'A' ? v : 0), 0), mm = (m, mi) => per.reduce((s, v, i) => s + (PATHS[i].move === m && !!PATHS[i].mirror === mi ? v : 0), 0), mv = m => per.reduce((s, v, i) => s + (PATHS[i].move === m ? v : 0), 0);
  console.log(`${name.padEnd(46)} walk ${String(mv('fwd')).padStart(5)} left ${String(mv('left')).padStart(5)} right ${String(mv('right')).padStart(5)}  returns ${String(tot).padStart(6)} (A ${String(A).padStart(5)} B ${String(tot - A).padStart(5)})  cols ${ST.cols} px!=round(exact) ${(100 * ST.bad / ST.cols).toFixed(2)}%  mean|err| ${(ST.abs / ST.cols).toFixed(3)} rms ${Math.sqrt(ST.sq / ST.cols).toFixed(3)}  vp runs ${ST.vpRuns}/${ST.runs}${ST.vpRuns ? `  incon>.5px ${ST.incon} (mean ${(ST.inconSum / ST.vpRuns).toFixed(2)})` : ''}`);
  if (process.env.MIR) console.log(`      original  walk ${mm("fwd", false)} left ${mm("left", false)} right ${mm("right", false)}   | mirrored  walk ${mm("fwd", true)} left ${mm("left", true)} right ${mm("right", true)}`);
  return tot; };
if (process.env.SEQ) { const [pi,c,k0,k1]=process.env.SEQ.split(",").map(Number); const fr=cache[pi]; for (let k=k0;k<k1;k++){ const f=fr[k], L=lookAsb(f.d[c],c), P=lookPerf(f.d[c],c), run=f.runs.find(r=>r[0]<=c&&c<=r[1]); console.log("f",k,"d",f.d[c],"asb px",L.px,"a",L.a,"perf",P.px,P.a,"exact",f.ex[c].toFixed(2),"run",run.join("-"),"main",M.heightNew(f.d[c],c)); } process.exit(0); }
if (process.env.STAT) { let spans=0, cols=0, tot=0, hist={}; for (const fr of cache) for (const f of fr) for (const [a,b] of f.runs) { tot++; const W=b-a; if (W<2) continue; spans++; cols+=W-1; const k=W<4?"2-3":W<8?"4-7":W<16?"8-15":W<32?"16-31":"32+"; hist[k]=(hist[k]??0)+1; } console.log("run entries",tot,"spans W>=2:",spans,"mean interior columns",(cols/spans).toFixed(2),JSON.stringify(hist)); process.exit(0); }
if (process.env.SCAN) { for (const c of [0,2,4,40,80]) { let prev=null, bad=[], first=null; for (let d=256; d<24*256; d++) { const L=lookAsb(d,c), V=4*L.px+L.a; if (prev!==null && V>prev) bad.push([d,prev,V]); prev=V; } console.log("col",c,"non-monotonic (V rises with d):",bad.length, bad.slice(0,8).map(b=>b.join(":")).join(" ")); } process.exit(0); }
if (process.env.PERF) globalThis.LK = lookPerf;
if (process.env.HEAT) { await import('./heat.mjs').then(m => m.heat({ cache, PATHS, fillMain, mk: () => ({
    'main': fillMain,
    'exact': (f, a, b, sd, h) => { for (let i = a; i <= b; i++) h[i] = Math.round(f.ex[i]); },
    'plain': fillAsmVP(globalThis.LK ?? lookAsb, false),
    'vp': fillAsmVP(lookAsb),
    'vp+eps': fillAsmVP(lookAsb, true, false, 8) }) })); process.exit(0); }
if (process.env.HLOOKS) { const { LOOKS, accuracy } = await import('./hlooks.mjs'); globalThis.DXMAX = 255;
  for (const [nm, look] of Object.entries(LOOKS)) { const a = accuracy(look); console.log('-- ' + nm + ': mean|err| ' + a.mean.toFixed(3) + ' rms ' + a.rms.toFixed(3) + ' worst ' + a.worst.toFixed(2) + ' (over .5px ' + (100 * a.over).toFixed(1) + '%)'); run('   asm vp, geo: ' + nm, fillAsmVP(look, true, false, 0, false, true)); }
  process.exit(0); }
run('upstream main (whole pixel)', fillMain);
run('EXACT heights (the floor)', (f, a, b, sd, h) => { for (let i = a; i <= b; i++) h[i] = Math.round(f.ex[i]); });
for (const [ln, look] of [['perfect-quarter lookup', lookPerf], ['as-built lookup', lookAsb]]) {
  console.log('== ' + ln + ' ==');
  run('stage C (as shipped)', fillStageC(look));
  run('ends line (ideal; ~ HFPC)', fillEnds(look));
  run('ends line at EFFECTIVE columns', fillEndsEff(look));
  globalThis.DXMAX = 255;
  run('ASM vp1 (integer, as built)', fillAsmVP(look));
  for (const [nm, e, pl] of [['exact', 'x', false], ['1/8', 8, false], ['1/4', 4, false], ['1/2', 2, false], ['exact +plain', 'x', true], ['1/8 +plain', 8, true], ['1/4 +plain', 4, true]]) { BR.clamp = BR.n = 0; run('ASM vp1 + eps ' + nm, fillAsmVP(look, true, false, e, pl)); console.log('      start error clamped: ' + BR.clamp + ' of ' + BR.n); }
  run('ASM vp1, direction by the vp side (geo)', fillAsmVP(look, true, false, 0, false, true));
  run('ASM vp1 + eps 1/8, geo', fillAsmVP(look, true, false, 8, false, true));
  run('ASM plain only, from the high end', fillAsmVP(look, false));
  run('ASM pc4 (from L, rising or falling)', fillPC4(look));
  if (process.env.PP) for (const [nm, fl] of [['pc4', fillPC4(look)], ['asm vp1', fillAsmVP(look)], ['ideal vp', fillVP(look, -1e9, 1e9, 1, false, true, false)]]) { const per = cache.map(fr => evalPath(fr, fl)); console.log('  per path', nm.padEnd(8), process.env.PP.split(',').map(i => '#' + i + ' ' + PATHS[+i].id + PATHS[+i].move[0] + ' ' + per[+i]).join('  ')); }
  run('ideal vp res 1 override', fillVP(look, -1e9, 1e9, 1, false, true, false));
}
