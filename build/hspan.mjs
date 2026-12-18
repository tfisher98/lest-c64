// hbuilt.mjs -- the AS-BUILT HFRAC pipeline (src/build-iray.mjs: hfBuild, castRay's hzLg, interpSpan's setup), in integers,
// against the references and the idealised model candidates, on all 120 paths (hrank.mjs's poses and returns metric).
//   node build/hbuilt.mjs            (run from the repo root)
import * as M from './hmodel.mjs';
import { PATHS } from './paths.mjs';
const NLOG = M.NLOG, hCos = M.hCos;
const nJofY = y => y < 64 ? y : y < 96 ? 64 + (y - 64) * 2 : y < 128 ? 128 + (y - 96) * 4 : y < 160 ? 256 + (y - 128) * 8 : 512 + (y - 160) * 16;
const nBinW = y => y < 64 ? 1 : y < 96 ? 2 : y < 128 ? 4 : y < 160 ? 8 : 16;
const nBASE = i => i < 2 ? i * 32 : i < 4 ? 64 + (i - 2) * 16 : i < 8 ? 96 + (i - 4) * 8 : i < 16 ? 128 + (i - 8) * 4 : 160 + (i - 16) * 2;
const nSHIFT = i => i < 2 ? 3 : i < 4 ? 4 : i < 8 ? 5 : i < 16 ? 6 : 7;
const H_SAT = Math.log2(2816 / 254), H_LC = Math.log2(Math.min(...hCos));

// ---- hfBuild, as in the builder (S the builder printed: 39.90) ----
const hfBuild = (S, bias, offMode = 'unit') => {
  const k0 = H_SAT + H_LC - 1 / S, lgk = j => S * (Math.log2(j) - k0 + H_LC);
  const off = m => offMode === 'unit' ? m : Math.round(8 * ((m + .5) / 8 - .5) * S * 1.4427 / 45);
  const LF = [...Array(176)].map((_, y) => Math.max(0, Math.round(8 * lgk(nJofY(y) + nBinW(y) / 2)) + bias + (offMode === 'unit' ? 0 : 0)));
  const cof8 = hCos.map(v => Math.round(8 * S * (Math.log2(v) - H_LC)));
  const E4 = [...Array(257)].map((_, k) => Math.round(4 * Math.max(1, Math.min(254, 2816 / 2 ** (Math.min(k, 255) / S + k0)))));
  const dI = [...Array(256)].map((_, k) => E4[k] - E4[k + 1]);
  const NDI = Math.max(...dI) + 1;
  const dq = [...Array(NDI * 8)].map((_, i) => 18 - Math.round((i >> 3) * (i & 7) / 8));
  return { kI: LF.map(v => v >> 3), fy: LF.map(v => v & 7), cI: cof8.map(v => v >> 3), cF: cof8.map(v => v & 7),
    eHi: E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo: E4.slice(0, 256).map(v => v & 3), dI8: dI.map(d => d * 8), dq, off };
};
// castRay's lookup: d (8.8) and column -> { px: colH, a: colHF }
const hfLook = (HF, d, c) => {
  const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
  const f = HF.fy[y] + HF.off(m) + HF.cF[c], q = f & 7, k = Math.min(255, HF.kI[y] + HF.cI[c] + (f >> 3));
  const A = HF.eLo[k] + HF.dq[HF.dI8[k] + q]; return { px: HF.eHi[k] + (A >> 2), a: A & 3 };
};
// interpSpan's setup and loop for a run [a, b]: P/a at both ends in, the interior columns out
const asmSpan = (PL, aL, PR, aR, dx, out, a) => {
  if (dx < 2) return;
  let da = aR - aL, dP = PR - PL, neg, dy = Math.abs(dP);
  neg = dP < 0 || (dP === 0 && da < 0);
  let N, T = dx, base;
  if (dy >= 64) { N = dy; base = dx >> 2; }
  else {
    const mag = (4 * dy + (neg ? -da : da)) & 255;
    if (dx < 64) { N = mag; T = 4 * dx; base = dx; }
    else if (dx < 128) { N = (mag >> 1) + (mag & 1); T = 2 * dx; base = dx >> 1; }
    else { N = (mag >> 2) + ((mag >> 1) & 1); T = dx; base = dx >> 2; }
  }
  const ap = neg ? 4 - aL : aL;
  let err = ap * base - (neg ? 1 : 0), h = PL;
  for (let i = 1; i < dx; i++) { err += N; while (err >= T) { err -= T; h += neg ? -1 : 1; } out[a + i] = h; }
};

// ---- poses and casts (hrank.mjs) ----
const levels = {};
const castFrames = (p, poses) => { const L = levels[p.id] ??= M.loadLevel(p.id); const frames = [];
  for (const s of poses) { const face = [], d = [];
    for (let c = 0; c < NLOG; c++) { const r = M.castInt(L, s.px16, s.py16, s.paq + M.rayOffQ[c]);
      face.push(r ? L.runId(r.cx, r.cy, r.side) : 'none'); d.push(Math.min(24 * 256 - 1, Math.max(1, r.d256))); }
    const runs = []; for (let a = 0; a < NLOG;) { let b = a; while (b + 1 < NLOG && face[b + 1] === face[a]) b++; runs.push([a, b]); a = b + 1; }
    frames.push({ d, runs }); }
  return frames; };
const synth = p => { const a = (p.pa + p.turn) / 256 * 2 * Math.PI, out = [];
  for (let t = 0; t < p.bench; t++) out.push({ px16: Math.round(p.x * 256 + t * p.step * 4 * Math.cos(a)), py16: Math.round(p.y * 256 + t * p.step * 4 * Math.sin(a)), paq: p.pa * 4 });
  return out; };
const cache = PATHS.map(p => castFrames(p, synth(p)));

// returns: fill(f, a, b, h) writes a run's heights into h
const evalPath = (frames, fill) => {
  const prev = new Int32Array(520).fill(-1), cur = new Int32Array(520), len = new Int32Array(520), h = new Array(160), top = new Array(160);
  let n = 0, first = true;
  for (const f of frames) {
    for (const [a, b] of f.runs) fill(f, a, b, h);
    for (let c = 0; c < 160; c++) top[c] = 100 - Math.min(h[c], 100);
    for (let tc = 0; tc < 40; tc++) for (let r = 0; r < 13; r++) { let sig = 0;
      for (let j = 0; j < 4; j++) { let v = 8 * r + 8 - top[tc * 4 + j]; v = v < 0 ? 0 : v > 8 ? 8 : v; sig = sig * 9 + v; }
      const i = tc * 13 + r;
      if (first) { cur[i] = sig; len[i] = 1; } else if (sig === cur[i]) len[i]++; else { if (prev[i] === sig && len[i] <= 8) n++; prev[i] = cur[i]; cur[i] = sig; len[i] = 1; } }
    first = false; }
  return 2 * n; };
const fillStd = (look, qb, endInt) => (f, a, b, h) => {
  const qz = qb === 0 ? Math.round : v => Math.floor(v * 2 ** qb + 0.5) / 2 ** qb;
  const hA = qz(look(f.d[a], a)), hB = endInt ? Math.round(look(f.d[b], b)) : qz(look(f.d[b], b));
  for (let i = a; i <= b; i++) h[i] = b === a ? Math.round(hA) : Math.round(hA + (hB - hA) * (i - a) / (b - a)); };
const fillAsm = HF => (f, a, b, h) => {
  const A = hfLook(HF, f.d[a], a), B = hfLook(HF, f.d[b], b);
  h[a] = A.px; h[b] = B.px; asmSpan(A.px, A.a, B.px, B.a, b - a, h, a); };
// the same lookup but the span as an ideal real-valued line between the quarter-pixel ends
const fillAsmIdeal = HF => (f, a, b, h) => {
  const A = hfLook(HF, f.d[a], a), B = hfLook(HF, f.d[b], b), hA = (4 * A.px + A.a - 2) / 4, hB = (4 * B.px + B.a - 2) / 4;
  for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(hA + (hB - hA) * (i - a) / (b - a)); };
// the lookup's own colH with the old integer span (stage A)
const fillAsmInt = HF => (f, a, b, h) => {
  const A = hfLook(HF, f.d[a], a), B = hfLook(HF, f.d[b], b);
  for (let i = a; i <= b; i++) h[i] = b === a ? A.px : Math.round(A.px + (B.px - A.px) * (i - a) / (b - a)); };

// ---- how the Bresenham loop is used: new (quarter pixel: N, T=4dx) against old (whole pixel: dP, dx) ----
const HFb = hfBuild(39.90, -4, 'unit');
const S = { runs: 0, spans: 0, cols: 0, splits: 0, steep: 0, newCarry: 0, oldCarry: 0, newSteps: [0, 0, 0, 0, 0], oldSteps: [0, 0, 0, 0, 0], frames: 0 };
const spanNew = (PL, aL, PR, aR, dx) => {            // one piece, dx < 64
  S.spans++; S.cols += dx - 1;
  const da = aR - aL, dP = PR - PL, neg = dP < 0 || (dP === 0 && da < 0), dy = Math.abs(dP);
  let N, T, unit;
  if (dy >= 64) { S.steep++; N = dy; T = dx; unit = dx >> 2; } else { N = 4 * dy + (neg ? -da : da); T = 4 * dx; unit = dx; }
  let err = (neg ? 4 - aL : aL) * unit - (neg ? 1 : 0);
  for (let i = 1; i < dx; i++) { err += N; if (err > 255) S.newCarry++; let st = 0; while (err >= T) { err -= T; st++; } S.newSteps[Math.min(st, 4)]++; }
};
const spanOld = (PL, PR, dx) => {
  const dy = Math.abs(PR - PL); let err = dx >> 1;
  for (let i = 1; i < dx; i++) { err += dy; if (err > 255) S.oldCarry++; let st = 0; while (err >= dx) { err -= dx; st++; } S.oldSteps[Math.min(st, 4)]++; }
};
const doSpan = (l, r, Pl, al, Pr, ar) => {
  const dx = r - l; if (dx < 2) return;
  if (dx >= 64) { S.splits++; const m = l + (dx >> 1), sP = Pl + Pr, t = ((al + ar) >> 1) + 2 * (sP & 1), pm = (sP >> 1) + (t >> 2), am = t & 3;
    doSpan(l, m, Pl, al, pm, am); doSpan(m, r, pm, am, Pr, ar); return; }
  spanNew(Pl, al, Pr, ar, dx); spanOld(Pl, Pr, dx);
};
for (const fr of cache) for (const f of fr) { S.frames++;
  for (const [a, b] of f.runs) { S.runs++; if (b - a < 2) continue;
    const A = hfLook(HFb, f.d[a], a), B = hfLook(HFb, f.d[b], b); doSpan(a, b, A.px, A.a, B.px, B.a); } }
console.log(`frames ${S.frames}; runs/frame ${(S.runs / S.frames).toFixed(1)}; spans (pieces) with interior/frame ${(S.spans / S.frames).toFixed(2)}; splits/frame ${(S.splits / S.frames).toFixed(2)}; steep ${S.steep}`);
console.log(`interior columns/frame ${(S.cols / S.frames).toFixed(1)}`);
console.log(`NEW: carry (err+N > 255) in ${(100 * S.newCarry / S.cols).toFixed(1)}% of columns; pixel steps 0/1/2/3/4+: ${S.newSteps.map(v => (100 * v / S.cols).toFixed(1) + '%').join(' ')}`);
console.log(`OLD: carry (err+dy > 255) in ${(100 * S.oldCarry / S.cols).toFixed(1)}% of columns; pixel steps 0/1/2/3/4+: ${S.oldSteps.map(v => (100 * v / S.cols).toFixed(1) + '%').join(' ')}`);

// ---- the wide spans (>= 64 columns): how steep, in quarter pixels over the whole span ----
const W = []; 
for (const fr of cache) for (const f of fr) for (const [a, b] of f.runs) { if (b - a < 64) continue;
  const A = hfLook(HFb, f.d[a], a), B = hfLook(HFb, f.d[b], b); W.push({ dx: b - a, M: Math.abs((4 * B.px + B.a) - (4 * A.px + A.a)) }); }
const hist = (xs, edges) => edges.map((e, i) => `${i ? edges[i - 1] + 1 : 0}..${e}: ${(100 * xs.filter(v => v <= e && (i === 0 || v > edges[i - 1])).length / xs.length).toFixed(0)}%`).join('  ');
console.log(`wide spans/frame ${(W.length / S.frames).toFixed(2)}; width: ${hist(W.map(w => w.dx), [79, 99, 119, 139, 159])}`);
console.log(`|M| quarter px over the span: ${hist(W.map(w => w.M), [0, 2, 4, 8, 16, 32, 64, 128, 1024])}`);

// ---- estimate: wide spans (>= 64 columns) with a run-based fill vs the split + cascade now ----
const est = (RUNCOST, DIVS, SETUP) => {
  let cur = 0, run = 0, wideCols = 0, nW = 0, fb = 0, hyb = 0;
  const pieces = dx => dx >= 64 ? pieces(dx >> 1) + pieces(dx - (dx >> 1)) : 1;
  for (const fr of cache) for (const f of fr) for (const [a, b] of f.runs) { const dx = b - a; if (dx < 64) continue;
    const A = hfLook(HFb, f.d[a], a), B = hfLook(HFb, f.d[b], b);
    const dP = B.px - A.px, da = B.a - A.a, neg = dP < 0 || (dP === 0 && da < 0), dy = Math.abs(dP), N = 4 * dy + (neg ? -da : da);
    const pc = pieces(dx), stepsC = dy, curCost = (pc - 1) * 230 + pc * (137 + 57) + (dx - 1) * 16 + stepsC * 20;
    cur += curCost; nW++; wideCols += dx - 1;
    const steps = Math.floor(N * dx / (4 * dx));         // about |dP| (+ the start phase)
    const runCost = N === 0 ? 40 + 5 * (dx - 1) : (dy >= 64 || N <= 4) ? curCost : SETUP + DIVS + (steps + 1) * RUNCOST + 5 * (dx - 1);
    run += runCost; if (N !== 0 && (dy >= 64 || N <= 4)) fb++; hyb += Math.min(curCost, runCost); }
  const fr = S.frames;
  return { cur: cur / fr, run: run / fr, hyb: hyb / fr, wide: nW / fr, cols: wideCols / fr, fb: fb / fr };
};
for (const [rc, dv, su] of [[40, 220, 120], [60, 220, 120], [80, 220, 120], [60, 140, 100]]) {
  const e = est(rc, dv, su);
  console.log(`run overhead ${rc}/run, divisions ${dv}, setup ${su}: wide spans/frame ${e.wide.toFixed(2)} (${e.cols.toFixed(0)} cols); now ${e.cur.toFixed(0)}/frame; run-based all ${e.run.toFixed(0)}; run-based where cheaper ${e.hyb.toFixed(0)}  => saves ${(e.cur - e.hyb).toFixed(0)}/frame (${(100 * (e.cur - e.hyb) / 38000).toFixed(1)}% of a 38K frame)`);
}
