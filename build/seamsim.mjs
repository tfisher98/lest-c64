// seamsim: the panel lines' placement (SEAMLOG, as built) and its shimmer, offline. Per path of shimmer.mjs's 120, per frame: the cast (integer DDA), the face runs, every cell
// boundary of every face wide and tall enough, the engine's chain for its column (log of |L| and D from the 7-bit mantissa, the eighth-unit atan page, the column table), the hold
// (last frame's line within the band), the four-column spacing, and the seam glyphs' cells; then the metric of shimmer.mjs: a text cell whose seam state changes and
// comes back within 8 frames.
//   node build/seamsim.mjs [mode...]       modes: eng (default), exact (the exact bearing, rounded), noh (no hold), engx (the chain, then the exact column kept to 1/8), ...
//   env: PER=n paths a level; LEVELS=1,4 to restrict; VERB=1 per-path rows
import * as M from './hmodel.mjs';
import { PATHS } from './paths.mjs';
const NLOG = M.NLOG, CTR = M.CTR, TANHALF = M.TANHALF, hCos = M.hCos;
// ---- the engine's tables (build-iray.mjs: S2S 64, S2M 7, eighth units) ----
const S2S = 64, S2U = 2048, S2Q8 = 188;
const s2LgM = [...Array(64)].map((_, j) => { const w = 2, m = 128 + j * w + (w - 1) / 2; return Math.min(S2S - 1, Math.round(S2S * Math.log2(m / 128))); });
const s2At8 = [...Array(256)].map((_, i) => Math.min(255, Math.round(Math.atan(2 ** (-i / S2S)) / (2 * Math.PI) * S2U)));
const s2C8 = [], s2F8 = [];
for (let o = 0; o <= S2Q8; o++) { const ex = CTR + Math.tan(o / S2U * 2 * Math.PI) / TANHALF * CTR, c = Math.min(NLOG - 1, Math.round(ex)); s2C8.push(c); s2F8.push(ex < c ? -1 : ex > c ? 1 : 0); }
// ---- the new chain (SEAMLOG512): R(v) = 512 e + 2 ix + f[ix] from the lookup's fold; lambda = R(L) - R(D); t by the 1/32-octave table with a chord (round(dI q / 16)) ----
const fT512 = [...Array(256)].map((_, i) => Math.round(512 * (Math.log2(1 + (i + .5) / 256) - (i + .5) / 256)));
const R512 = v => { const e = 31 - Math.clz32(v); const ix = e >= 8 ? (v >> (e - 8)) & 255 : (v << (8 - e)) & 255; return 512 * e + 2 * ix + fT512[ix]; };
const TAB = [...Array(129)].map((_, k) => Math.min(255, Math.round(Math.atan(2 ** (-k / 32)) / (2 * Math.PI) * S2U)));
const DI = [...Array(128)].map((_, k) => TAB[k] - TAB[k + 1]);
const t512 = mu => { let k = mu >> 4, q = mu & 15, n = 0; while (k >= 128) { k -= 32; n++; } if (n >= 8) return 0; return (TAB[k] - Math.round(DI[k] * q / 16)) >> n; };
const logq = v => { const e = 31 - Math.clz32(v); const m = e >= 7 ? v >> (e - 7) : v << (7 - e); return (e + 1) * S2S + s2LgM[(m >> 1) - 64]; };
const tOf = lam => { let y = 0; while (lam >= 256) { lam -= S2S; y++; if (y >= 8) return 0; } return s2At8[lam] >> y; };
// the engine's angle off the normal, in eighths: L, D 8.8 magnitudes (L may be 0)
const angEng = (L, D) => { if (L === 0) return 0; const lam = logq(L) - logq(D); return lam >= 0 ? 512 - tOf(lam) : tOf(-lam); };
const X8 = [...Array(189)].map((_, i) => Math.round(8 * (CTR + Math.tan(i / S2U * 2 * Math.PI) / TANHALF * CTR)));
const atanX = m => Math.atan(2 ** (-m / S2S)) / (2 * Math.PI) * S2U;
const angExact = (L, D) => Math.atan2(L, D) / (2 * Math.PI) * S2U;
const colOf = o => { const a = Math.abs(o); if (a > S2Q8) return null; return o >= 0 ? { c: s2C8[a], s: s2F8[a] } : { c: NLOG - 1 - s2C8[a], s: -s2F8[a] }; };
const colExact = o => CTR + Math.tan(o / S2U * 2 * Math.PI) / TANHALF * CTR;
// ---- frames ----
const levels = {};
const synth = p => { const a = (p.pa + p.turn) / 256 * 2 * Math.PI, out = [];
  for (let t = 0; t < p.bench; t++) out.push({ px16: Math.round(p.x * 256 + t * p.step * 4 * Math.cos(a)), py16: Math.round(p.y * 256 + t * p.step * 4 * Math.sin(a)), paq: p.pa * 4 });
  return out; };
const SEAMWIDE = 7, SEAMCUT = 11;
if (process.env.DUMP) globalThis.DUMP = [];
const modes = process.argv.slice(2).length ? process.argv.slice(2) : ['eng'];
const PER = +(process.env.PER ?? 0), LV = process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : null;
const paths = PATHS.filter(p => !LV || LV.includes(p.id));
const norm8 = x => ((x % S2U) + S2U) % S2U;
// one frame's placed lines for a mode: [{ c, cells rows }] from the pose
const ERR = []; const fbErr = new Map(); let fbNew = new Map();
const frameLines = (L, s, prev, mode, info) => {
  const casts = []; for (let c = 0; c < NLOG; c++) casts.push(M.castInt(L, s.px16, s.py16, s.paq + M.rayOffQ[c]));
  const d = casts.map(r => r ? Math.min(24 * 256 - 1, Math.max(1, r.d256)) : 1);
  const h = d.map((dd, c) => Math.min(254, 22528 / (dd * hCos[c])));
  const face = casts.map(r => r ? L.runId(r.cx, r.cy, r.side) : 'none');
  const view8 = s.paq * 2, lines = [];
  const hold = !mode.noh; const runKeys = new Map();
  let a = 0;
  while (a < NLOG) {
    let b = a; while (b + 1 < NLOG && face[b + 1] === face[a]) b++;
    const ra = casts[a], rb = casts[b];
    if (info && ra) { const yp0 = ra.side >= 2, pl0 = ra.side === 0 ? ra.cx : ra.side === 1 ? ra.cx + 1 : ra.side === 2 ? ra.cy : ra.cy + 1; runKeys.set((yp0 ? "y" : "x") + pl0, (b - a >= SEAMWIDE && Math.max(h[a], h[b]) >= SEAMCUT) ? { a, b, ok: 1 } : { a, b, ok: 0, why: b - a < SEAMWIDE ? "narrow" : "short" }); }
    if (ra && rb && b - a >= SEAMWIDE && Math.max(h[a], h[b]) >= SEAMCUT) {
      const side = ra.side, yp = side >= 2;   // y-plane: the wall runs along x
      const ua = yp ? ra.cx : ra.cy, ub = yp ? rb.cx : rb.cy;
      const plane = side === 0 ? ra.cx : side === 1 ? ra.cx + 1 : side === 2 ? ra.cy : ra.cy + 1;
      const along = yp ? s.px16 : s.py16, out = yp ? s.py16 : s.px16;
      const Dv = plane * 256 - out; const D = Math.abs(Dv);
      if (ua !== ub && D > 0) {
        const theta0 = yp ? (Dv > 0 ? 512 : 1536) : (Dv > 0 ? 0 : 1024);
        const lo = Math.min(ua, ub) + 1, hi = Math.max(ua, ub), nearA = h[a] >= h[b];
        const ks = []; for (let k = lo; k <= hi; k++) ks.push(k);
        // the near end first: its boundaries nearest it
        const nearU = nearA ? ua : ub; ks.sort((p, q) => Math.abs(p - nearU) - Math.abs(q - nearU));
        const mine = [];
        for (const k of ks) {
          const key = (yp ? "y" : "x") + plane + ":" + k; const rej = w => { if (info) info.rej.set(key, w); }; if (info) info.cand.add(key);
          const Lv = k * 256 - along, Lm = Math.abs(Lv);
          // the exact bearing off the normal, signed: which side of the normal the boundary lies
          const sgn = yp ? (Dv > 0 ? -Lv : Lv) : (Dv > 0 ? Lv : -Lv);      // y-plane south: +x is counter-clockwise from the normal (south 512 -> east 0); x-plane east: +y is clockwise
          const sg = sgn >= 0 ? 1 : -1;
          let A;
          if (Lm === 0) A = 0; else if (mode.ASM) { if (globalThis.DUMP && Math.random() < 0.05) globalThis.DUMP.push(Lm + "," + D); const lam = R512(Lm) - R512(D); A = lam >= 0 ? 512 - t512(lam) : t512(-lam); } else if (mode.P) { const P = mode.P; const lg = v => { const e = 31 - Math.clz32(v), x = v / 2 ** e; return P.S * e + (P.M >= 16 ? P.S * Math.log2(x) : Math.round(P.S * Math.log2((Math.floor(x * 2 ** (P.M - 1)) + 0.5) / 2 ** (P.M - 1)))); };
            const lam = P.M >= 16 ? P.S * Math.log2(Lm / D) : lg(Lm) - lg(D), T = P.T ?? P.S, tab = i => Math.round(Math.atan(2 ** (-i / T)) / (2 * Math.PI) * S2U * P.F) / P.F, q = m => { const u = m * T / P.S, i0 = Math.floor(u), f = u - i0; return P.T && P.T !== P.S ? tab(i0) * (1 - f) + tab(i0 + 1) * f : tab(Math.round(u)); }; A = lam >= 0 ? 512 - q(P.M >= 16 ? lam : Math.round(lam)) : q(P.M >= 16 ? -lam : Math.round(-lam));  if (P.R !== 0) A = Math.round(A * P.F) / P.F; } else { const lam = mode.lgEx ? 64 * Math.log2(Lm / D) : logq(Lm) - logq(D);
            if (mode.atEx) A = lam >= 0 ? 512 - atanX(lam) : atanX(-lam); else { const li = Math.round(lam); A = li >= 0 ? 512 - tOf(li) : tOf(-li); } }
          const w = theta0 + sg * A - view8;
          let ow = ((w + 1024) % S2U + S2U) % S2U - 1024;
          if (mode.fa) { const kid = (yp ? 7 : 0) + plane * 24 + k, ep = fbErr.get(kid) ?? 0, wi = Math.round(w + mode.fa * ep); fbNew.set(kid, wi - w); fbNew.set("k:" + key, kid); ow = ((wi + 1024) % S2U + S2U) % S2U - 1024; }          // wrapped to -1024..1023
          let pc, ps;
          if (mode.clEx || mode.P) { const ex = colExact(ow); if (Math.abs(ow) > S2Q8 + 1) { rej("offscreen"); continue; } pc = Math.round(ex); ps = ex < pc ? -1 : ex > pc ? 1 : 0; }
          else { const r = colOf(Math.round(ow)); if (!r) { rej("offscreen"); continue; } pc = r.c; ps = r.s; }
          let col = pc, dir = 0;
          if (mode.e8s) { const o = ow, a = Math.abs(o); if (a > 188) { rej("offscreen"); continue; } const x8 = o >= 0 ? X8[a] : 1272 - X8[a], hsh = (k + 5 * plane + 11 * (yp ? 1 : 0)) & (mode.e8s.n - 1), adj = ERR[hsh] ?? 0, c = (x8 + adj + 4) >> 3; col = c; const e = 8 * c - x8; fbNew.set("k:" + key, hsh); fbNew.set(hsh, (mode.e8s.a * e) >> mode.e8s.sh); }
          if (mode.fb) { const F = mode.fb, xq = Math.round(colExact(ow) * F.q) / F.q, kid = F.n ? ((yp ? 1 : 0) * 7 + plane * 24 + k) % F.n : key, ep = fbErr.get(kid) ?? 0; col = Math.round(xq + F.a * ep); fbNew.set(kid, col - xq); fbNew.set("k:" + key, kid); }
          if (mode.guard) { for (const [p, pd] of prev) if (Math.abs(p - pc) <= (mode.guard === 2 ? 2 : 1)) { const m = pc - p; if (m !== 0 && pd && Math.sign(m) === -pd) { col = p; dir = pd; } else { dir = m ? Math.sign(m) : pd; } break; } }
          else if (!mode.fb && !mode.guard && hold && prev.size) for (const p of prev) if (p - pc === 0 || p - pc === ps) { col = p; break; }
          if (col < 0 || col >= NLOG) { rej("offscreen"); continue; }
          if (col < a + 4 || col > b - 3) { rej("corner"); continue; }
          if (h[col] < SEAMCUT) { rej("height"); continue; }
          if (lines.some(l => Math.abs(l.c - col) < 4) || mine.some(l => Math.abs(l.c - col) < 4)) { rej("spacing"); continue; }
          if (mode.e8s && fbNew.has("k:" + key)) { const hh = fbNew.get("k:" + key); ERR[hh] = fbNew.get(hh); }
          if ((mode.fb || mode.fa) && fbNew.has("k:" + key)) { const kk = fbNew.get("k:" + key); fbErr.set(kk, fbNew.get(kk)); }
          mine.push({ c: col, ex: (mode.clEx || mode.P ? colExact(ow) : colExact(ow)), h: h[col], key, dir: mode.guard ? dir : 0 }); if (info) info.placed.add(key);
        }
        lines.push(...mine);
      }
    }
    a = b + 1;
  }
  if (info) info.runKeys = runKeys;
  return lines;
};
const rowsOf = h => { const rs = Math.ceil((100 - Math.min(100, h)) / 8); const out = []; for (let r = rs; r <= 12; r++) out.push(r); return out; };
const RV = { same: 0, diffAlive: 0, diffGone: 0, diffNew: 0 }; const TOT = { krev: 0, kback: 0, kmoves: 0, jump: 0, fast: 0, osc: 0, moves: 0 }; const KIND = { swap: 0, pres: 0 }; const WHY = {}; const FLK = {};
const runPath = (p, mode) => {
  fbErr.clear(); ERR.length = 0;
  const L = levels[p.id] ??= M.loadLevel(p.id), poses = synth(p);
  let kprev = null; const kline = new Map(); const SS = { jump: 0, fast: 0, osc: 0, moves: 0 }; let sprev = null, scame = null;
  const gone = new Map(); let pinfo = null, prows = new Map(); let prev = mode.guard ? new Map() : new Set(); const cells = new Int8Array(40 * 13); const hist = [];   // per cell: [last state, len, prev state]
  const st = new Map(); let ret = 0, jumps = 0, frames = 0;
  const cur = Array.from({ length: 40 * 13 }, () => ({ prev: -1, cur: 0, len: 0 }));
  poses.forEach((s, fi) => {
    const info = { placed: new Set(), rej: new Map(), cand: new Set() }; const lines = frameLines(L, s, prev, mode, info); prev = mode.guard ? new Map(lines.map(l => [l.c, l.dir])) : new Set(lines.map(l => l.c));
    const rowsN = new Map(lines.map(l => [l.key, rowsOf(l.h).length]));
    if (pinfo) { const why = (key, other) => { if (other.rej.has(key)) return other.rej.get(key); if (other.cand.has(key)) return "cand"; const pl = key.split(":")[0], rk = other.runKeys.get(pl); return !rk ? "runlost" : rk.ok ? "range" : rk.why; };
      for (const key of pinfo.placed) if (!info.placed.has(key)) { const w = "vanish:" + why(key, info); WHY[w] = (WHY[w] ?? 0) + 2 * (prows.get(key) ?? 0); gone.set(key, { fi, w, rows: prows.get(key) ?? 0 }); }
      for (const key of info.placed) if (!pinfo.placed.has(key)) { const w = "appear:" + why(key, pinfo); WHY[w] = (WHY[w] ?? 0) + 2 * (rowsN.get(key) ?? 0); const g = gone.get(key); if (g && fi - g.fi <= 8) { const k2 = g.w + " (back within 8: key)"; FLK[k2] = (FLK[k2] ?? 0) + 2 * Math.min(g.rows, rowsN.get(key) ?? 0); } } }
    pinfo = info; prows = rowsN;
    const state = new Int8Array(40 * 13);
    for (const l of lines) { const cc = l.c >> 2, sub = (l.c & 3) + 1; for (const r of rowsOf(l.h)) state[r * 40 + cc] = sub; }
    const kcur = new Array(520).fill(null); for (const l of lines) for (const r of rowsOf(l.h)) kcur[r * 40 + (l.c >> 2)] = l.key; const keysNow = new Set(lines.map(l => l.key)); const keysPrev = kprev ? new Set(kprev.filter(Boolean)) : new Set();
    { const now = [...Array(13)].map((_, r) => { const xs = []; for (let c = 0; c < 40; c++) { const v = state[r * 40 + c]; if (v > 0) xs.push(c * 4 + v - 1); } return xs; });
      if (sprev) { const next = [...Array(13)].map(() => new Map());
        for (let r = 0; r < 13; r++) for (const x of now[r]) { let pp = null; for (const q of sprev[r]) if (Math.abs(q - x) <= 4 && (pp === null || Math.abs(q - x) < Math.abs(pp - x))) pp = q; if (pp === null) continue;
          const d = Math.abs(x - pp), sx = Math.sign(x - pp), was = scame[r].get(pp); SS.moves++; next[r].set(x, { d, dir: sx || (was?.dir ?? 0) });
          if (d >= 2 && was) { if (was.d === 0) SS.jump++; else SS.fast++; } if (sx && was?.dir && sx !== was.dir) { SS.osc++; const kx = kcur[r * 40 + (x >> 2)], kp = kprev ? kprev[r * 40 + (pp >> 2)] : null; if (kx === kp) RV.same++; else if (kp && keysNow.has(kp)) RV.diffAlive++; else if (kx && !keysPrev.has(kx)) RV.diffNew++; else RV.diffGone++; } }
        scame = next; } else scame = [...Array(13)].map(() => new Map());
      sprev = now; }
    for (const l of lines) { const w = rowsOf(l.h).length, st = kline.get(l.key); const exc = l.ex;
      if (st) { const dc = l.c - st.c, dx = exc - st.ex; if (dc) { TOT.kmoves += w; if (st.dir && Math.sign(dc) === -st.dir) TOT.krev += w; if (Math.abs(dx) < 0.05 || Math.sign(dc) !== Math.sign(dx)) TOT.kback += w; } kline.set(l.key, { c: l.c, ex: exc, dir: dc ? Math.sign(dc) : st.dir }); } else kline.set(l.key, { c: l.c, ex: exc, dir: 0 }); }
    for (let i = 0; i < 520; i++) { const v = state[i], q = cur[i];
      if (fi === 0) { q.cur = v; q.len = 1; continue; }
      if (v === q.cur) { q.len++; continue; }
      if (q.prev === v && q.len <= 8 && (v > 0 || q.cur > 0)) { ret++; if (v > 0 && q.cur > 0) KIND.swap++; else KIND.pres++; }
      q.prev = q.cur; q.cur = v; q.len = 1; }
    kprev = kcur; frames++;
  });
  for (const k in SS) TOT[k] += 2 * SS[k];
  return 2 * ret;   // both halves
};
const X3 = { lgEx: true, atEx: true, clEx: true };
const MODES0 = { e8s: { ASM: true, noh: true, e8s: { a: 3, sh: 2, n: 32 } }, e8s5: { ASM: true, noh: true, e8s: { a: 1, sh: 1, n: 32 } }, e8s32: { ASM: true, noh: true, e8s: { a: 3, sh: 2, n: 64 } }, fb50n16: { ASM: true, noh: true, fb: { a: 0.5, q: 4, n: 16 } }, fb50n32: { ASM: true, noh: true, fb: { a: 0.5, q: 4, n: 32 } }, fb50n64: { ASM: true, noh: true, fb: { a: 0.5, q: 4, n: 64 } }, fb50n128: { ASM: true, noh: true, fb: { a: 0.5, q: 4, n: 128 } }, fb50n256: { ASM: true, noh: true, fb: { a: 0.5, q: 4, n: 256 } }, fb0: { ASM: true, noh: true, fb: { a: 0, q: 4 } }, fb25: { ASM: true, noh: true, fb: { a: 0.25, q: 4 } }, fb50: { ASM: true, noh: true, fb: { a: 0.5, q: 4 } }, fb75: { ASM: true, noh: true, fb: { a: 0.75, q: 4 } }, fb100: { ASM: true, noh: true, fb: { a: 1, q: 4 } }, fb50q8: { ASM: true, noh: true, fb: { a: 0.5, q: 8 } }, fb50q2: { ASM: true, noh: true, fb: { a: 0.5, q: 2 } }, asm: { ASM: true, noh: true }, asmg: { ASM: true, noh: true, guard: 1 }, asmg2: { ASM: true, noh: true, guard: 2 }, asmh: { ASM: true }, eng: {}, exact: X3, noh: { noh: true }, exactnoh: { ...X3, noh: true },
  lg: { lgEx: true }, at: { atEx: true }, cl: { clEx: true }, lgat: { lgEx: true, atEx: true }, atcl: { atEx: true, clEx: true }, lgcl: { lgEx: true, clEx: true },
  lgn: { lgEx: true, noh: true }, atn: { atEx: true, noh: true }, cln: { clEx: true, noh: true }, lgatn: { lgEx: true, atEx: true, noh: true }, atcln: { atEx: true, clEx: true, noh: true }, lgcln: { lgEx: true, clEx: true, noh: true } };
const MODES = new Proxy(MODES0, { get: (o, k) => { if (typeof k === "string" && k.startsWith("pa:")) { const [F, al] = k.slice(3).split(",").map(Number); return { P: { M: 9, S: 512, F, T: 32, R: 1 }, noh: true, fa: al }; } if (typeof k === "string" && k.startsWith("pf:")) { const [M, S, F, T, al, q] = k.slice(3).split(",").map(Number); return { P: { M, S, F, T, R: 1 }, noh: true, fb: { a: al, q } }; } if (typeof k === "string" && k.startsWith("p:")) { const [M, S, F, h, T, R] = k.slice(2).split(",").map(Number); return { P: { M, S, F, T, R }, noh: !h }; } return o[k]; } });

for (const name of modes) {
  const mode = MODES[name]; if (!mode) throw new Error('mode ' + name);
  let tot = 0; const per = [];
  for (const p of paths) { const r = runPath(p, mode); per.push(r); tot += r; if (process.env.VERB) console.log(name, p.set.slice(0, 60), r); }
  console.log(name.padEnd(10), 'seam returns', tot, 'over', paths.length, 'paths   (cell returns: sub-column swaps', KIND.swap, ' appear/vanish', KIND.pres, ')'); console.log('           by line identity (row-weighted x2): moves', 2 * TOT.kmoves, ' reversals', 2 * TOT.krev, ' moves against the exact motion or with none', 2 * TOT.kback); console.log('           reversals (x2 for both halves) by what the matched pair is: same boundary', 2 * RV.same, ' other boundary, the old one still placed', 2 * RV.diffAlive, ' old one gone, new one just appeared', 2 * RV.diffNew, ' old one gone, other', 2 * RV.diffGone); for (const k in RV) RV[k] = 0; console.log('           seam jumps', TOT.jump, ' fast moves', TOT.fast, ' reversals', TOT.osc, ' (moves', TOT.moves + ')'); for (const k in TOT) TOT[k] = 0; KIND.swap = KIND.pres = 0; if (process.env.WHY) { console.log('  row-weighted line transitions by reason (each vanish/appear toggles ~ a return when it comes back):'); for (const [k, v] of Object.entries(WHY).sort((a, b) => b[1] - a[1])) console.log('   ', k.padEnd(22), v); } if (process.env.WHY) { console.log('  vanish then back within 8 frames, row-weighted, by the vanish reason (flicker):'); for (const [k, v] of Object.entries(FLK).sort((a, b) => b[1] - a[1])) console.log('   ', k.padEnd(34), v); } for (const k in WHY) delete WHY[k]; for (const k in FLK) delete FLK[k];
}

if (process.env.DUMP) { const fsm = await import("fs"); fsm.writeFileSync(process.env.DUMP, globalThis.DUMP.join(String.fromCharCode(10))); console.log("dumped", globalThis.DUMP.length, "boundary samples (|L|, D in 1/256 cells)"); }
