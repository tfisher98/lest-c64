// seammodel.mjs -- offline model of panel-seam placement: the engine's current method (calcU at
// the span ends + seamOne's interpolation, in its own integer arithmetic) against "option 2"
// (project each boundary directly: atan of L/D by a log difference, then angle -> column), both
// against the exact projection. Walk and spin trajectories on every level's map.
//
//   node seammodel.mjs [levels=1,2,...] [--csv out.csv]
import { mapOf, LEVEL_IDS, LEVEL_START, LEVEL_WALLS } from '../src/levels.mjs';

// ---------------- the engine's projection and tables (copied from build-iray.mjs) ----------------
const NLOG = 160, FOV = 47, CTR = (NLOG - 1) / 2, TANHALF = Math.tan(FOV / 2 / 256 * 2 * Math.PI);
const rayOffQ = [...Array(NLOG)].map((_, c) => Math.round(Math.atan((c - CTR) / CTR * TANHALF) / (2 * Math.PI) * 1024));
const qcos = [...Array(256)].map((_, q) => Math.min(255, Math.round(Math.abs(Math.cos(q / 1024 * 2 * Math.PI)) * 256)));
const recip = [...Array(256)].map((_, n) => n === 0 ? 65535 : Math.min(65535, Math.round(65536 / n)));
const HROWS = 256;
const hJofY = y => y < 128 ? y : y < 192 ? 128 + ((y - 128) << 1) : 256 + ((y - 192) << 3);
const HZBASE = [...Array(24)].map((_, i) => i < 4 ? i * 32 : i < 8 ? 128 + (i - 4) * 16 : 192 + (i - 8) * 4);
const HZSHIFT = i => i < 4 ? 3 : i < 8 ? 4 : 6;
const hCos = [...Array(NLOG)].map((_, c) => { const x = (c - CTR) / CTR * TANHALF; return 1 / Math.sqrt(1 + x * x); });
const hBinW = y => y < 128 ? 1 : y < 192 ? 2 : 8;
const H_SAT = Math.log2(2816 / 254), H_LC = Math.log2(Math.min(...hCos));
const hBuild = S => {
  const k0 = H_SAT + H_LC - 1 / S;
  const cof = hCos.map(v => Math.round(S * (Math.log2(v) - H_LC)));
  const log = [...Array(HROWS)].map((_, y) => { const lo = hJofY(y), w = hBinW(y);
    return Math.max(0, Math.round(S * ((Math.log2(lo + w / 4) + Math.log2(lo + 3 * w / 4)) / 2 - k0 + H_LC) - 0.5)); });
  const exp = [...Array(256)].map((_, k) => Math.max(1, Math.min(254, Math.round(2816 / 2 ** (k / S + k0)))));
  return { S, cof, log, exp, top: Math.max(...log) + Math.max(...cof) + 1 };
};
let HL; for (let S = 60; ; S -= 0.05) { HL = hBuild(S); if (HL.top <= 255) break; }
const colHOf = (d, c) => {   // castRay's height lookup: d = hit distance in 1/256 cells
  const H = Math.min(23, d >> 8), Lo = d & 255, y = HZBASE[H] | (Lo >> HZSHIFT(H)), C = (Lo >> (HZSHIFT(H) - 1)) & 1;
  return HL.exp[HL.log[y] + HL.cof[c] + C];
};
const SEAMWIDE = 7, SEAMFAR = 11, HYSN = 12;
const exactCol = relQ => CTR + Math.tan(relQ / 1024 * 2 * Math.PI) / TANHALF * CTR;   // relQ in quarter units

// ---------------- the map and its wall runs (as build-iray.mjs makes them) ----------------
function levelGeo(n) {
  const rows = mapOf(n).map(r => r.split(''));
  // (a normal build punches nothing: WALLOFF sub-builds only)
  const H = rows.length, W = rows[0].length;
  const wall = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? true : rows[y][x] === '#';
  const runW = new Map(), runE = new Map(), runN = new Map(), runS = new Map(), plane = [0], face = [0];
  let next = 1; const nr = (p, f) => { plane[next] = p; face[next] = f; return next++; };
  for (let x = 0; x < W; x++) { let wp = false, ep = false, wI = 0, eI = 0;
    for (let y = 0; y < H; y++) { const wf = wall(x, y) && !wall(x - 1, y), ef = wall(x, y) && !wall(x + 1, y);
      if (wf) { if (!wp) wI = nr(x, 'W'); runW.set(y * W + x, wI); } wp = wf;
      if (ef) { if (!ep) eI = nr(x + 1, 'E'); runE.set(y * W + x, eI); } ep = ef; } }
  for (let y = 0; y < H; y++) { let np = false, sp = false, nI = 0, sI = 0;
    for (let x = 0; x < W; x++) { const nf = wall(x, y) && !wall(x, y - 1), sf = wall(x, y) && !wall(x, y + 1);
      if (nf) { if (!np) nI = nr(y, 'N'); runN.set(y * W + x, nI); } np = nf;
      if (sf) { if (!sp) sI = nr(y + 1, 'S'); runS.set(y * W + x, sI); } sp = sf; } }
  return { W, H, wall, runW, runE, runN, runS, plane, face };
}
// exact DDA from (x0, y0) along angle th: { t, run, cell, xFace }
function cast(g, x0, y0, th) {
  const dx = Math.cos(th), dy = Math.sin(th);
  let cx = Math.floor(x0), cy = Math.floor(y0);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const tdx = dx === 0 ? Infinity : Math.abs(1 / dx), tdy = dy === 0 ? Infinity : Math.abs(1 / dy);
  let tx = dx === 0 ? Infinity : (dx > 0 ? cx + 1 - x0 : x0 - cx) * tdx;
  let ty = dy === 0 ? Infinity : (dy > 0 ? cy + 1 - y0 : y0 - cy) * tdy;
  for (let i = 0; i < 200; i++) {
    if (tx < ty) { cx += sx; const t = tx; tx += tdx;
      if (g.wall(cx, cy)) { const cell = cy * g.W + cx; return { t, cell, xFace: true, run: (sx > 0 ? g.runW : g.runE).get(cell) ?? 0 }; } }
    else { cy += sy; const t = ty; ty += tdy;
      if (g.wall(cx, cy)) { const cell = cy * g.W + cx; return { t, cell, xFace: false, run: (sy > 0 ? g.runN : g.runS).get(cell) ?? 0 }; } }
  }
  return null;
}

// ---------------- one frame: the engine's pieces and every boundary seamSpan would place ----------------
function frame(g, px, py, paq) {   // px, py in 1/256 cells; paq the view angle in quarter units
  const col = [];
  for (let c = 0; c < NLOG; c++) {
    const q = (paq + rayOffQ[c]) & 1023, h = cast(g, px / 256, py / 256, q / 1024 * 2 * Math.PI);
    const d = Math.min(23 * 256 + 255, Math.floor(h.t * 256));
    col.push({ q, d, h: colHOf(d, c), run: h.run, cell: h.cell, xFace: h.xFace });
  }
  // pieces: a run on screen, split where its saturation changes (the sweep's delimiters)
  const pieces = []; let s = 0;
  for (let c = 1; c <= NLOG; c++)
    if (c === NLOG || col[c].run !== col[s].run || (col[c].h >= 254) !== (col[c - 1].h >= 254)) { pieces.push([s, c - 1]); s = c; }
  const out = [];
  for (const [L, R] of pieces) {
    const a = col[L], b = col[R];
    if (!a.run || a.cell === b.cell) continue;                       // idT test
    const Wd = R - L; if (Wd < SEAMWIDE) continue;                   // too narrow
    if (Math.max(a.h, b.h) < SEAMFAR) continue;                      // too far (ssTall)
    const ua = calcU(px, py, a, L), ub = calcU(px, py, b, R);
    if ((ua >> 8) === (ub >> 8)) continue;                           // no boundary crossed
    const nearL = a.h >= b.h, nH = (nearL ? ua : ub) >> 8, fH = (nearL ? ub : ua) >> 8;
    const ks = []; if (nH > fH) for (let k = nH; k > fH; k--) ks.push(k); else for (let k = nH + 1; k <= fH; k++) ks.push(k);
    const xPlane = a.xFace, pl = g.plane[a.run];
    for (const k of ks) {
      // the exact column: the boundary point (pl, k) on an x-plane, (k, pl) on a y-plane
      const bx = xPlane ? pl : k, by = xPlane ? k : pl;
      let rel = (Math.atan2(by - py / 256, bx - px / 256) / (2 * Math.PI) * 1024 - paq) % 1024;
      if (rel > 512) rel -= 1024; if (rel < -512) rel += 1024;
      const xs = exactCol(rel);
      if (!(xs >= L && xs <= R)) continue;                            // off this piece (a ray-angle edge case)
      out.push({ key: `${a.run}:${k}`, xs, L, R, W: Wd, hL: a.h, hR: b.h, ua, ub, k, xPlane, pl, rel });
    }
  }
  return out;
}
// calcU, as the 6502 does it: d * |sin| or |cos| at the ray's own quarter angle, from qcosT, plus p
function calcU(px, py, cl) {
  let q = cl.q; const yFace = !cl.xFace;           // a y-face: u runs along x, |cos| = |sin(q + 256)|
  if (yFace) q = (q + 256) & 1023;
  const quad = q >> 8, r = q & 255;
  const fr = (quad & 1) ? qcos[r] : r === 0 ? 0 : qcos[256 - r];
  const s = (fr * cl.d) >> 8;                       // sideMul: fr/256 * d, 16 bits
  const p = yFace ? px : py;
  return (quad & 2) ? (p - s) & 0xffff : (p + s) & 0xffff;
}
// seamOne's solve, bit for bit: -> { FH, plo } or null (degenerate)
function seamOneCur(b) {
  const k = b.k * 256;
  let a = Math.abs(((b.ua - k) << 16) >> 16), bb = Math.abs(((b.ub - k) << 16) >> 16);
  a &= 0xffff; bb &= 0xffff;
  while ((a >> 8) | (bb >> 8)) { a >>= 1; bb >>= 1; }
  let P = b.hL * a, Q = b.hR * bb, sum = P + Q;
  if (sum >= 65536) { sum >>= 1; P >>= 1; }
  while (sum >= 256) { sum >>= 1; P >>= 1; }
  if (sum === 0) return null;
  const prod = (P & 255) * recip[sum];             // sideMul(sPlo, recip): A = bits 16-23
  const t = (prod >> 16) ? 255 : (prod >> 8) & 255;
  const off = t * b.W;
  return { FH: b.L + (off >> 8), plo: off & 255 };
}
// option 2: the boundary's angle from the wall plane, atan(L / D), then angle -> column.
//   cfg.mode 'float': exact arithmetic (the ceiling); 'q': quantised tables --
//   logs of L and D by normalising to an M-bit mantissa (S entries an octave), atan of the log
//   difference into 1/A quarter-units, and the column by interpolating a quarter-unit table in 1/16ths
function seamOpt2(b, px, py, paq, cfg) {
  const pAlong = b.xPlane ? py : px, pPerp = b.xPlane ? px : py;
  const Lr = b.k * 256 - pAlong, Dr = b.pl * 256 - pPerp;            // 8.8, signed
  const sgnD = Dr >= 0 ? 1 : -1, D = Math.abs(Dr), Labs = Math.abs(Lr), sgnL = Lr >= 0 ? 1 : -1;
  if (D === 0) return null;
  let A;                                                              // atan(|L|/D) in quarter-units
  if (cfg.mode === 'float') A = Math.atan(Labs / D) / (2 * Math.PI) * 1024;
  else {
    const lg = v => { if (v === 0) return -Infinity; let e = 0, m = v; while (m >= 2 ** cfg.M) { m >>= 1; e++; } while (m < 2 ** (cfg.M - 1)) { m <<= 1; e--; }
      return Math.round(cfg.S * (e + Math.log2(m))); };                // integer, S per octave (table on the mantissa)
    if (Labs === 0) A = 0;
    else { const lam = lg(Labs) - lg(D), r = 2 ** (lam / cfg.S);
      A = Math.round(Math.atan(r) / (2 * Math.PI) * 1024 * cfg.A) / cfg.A; }   // the atan table's output step
  }
  // the world angle, by which side of the player the plane is (x-plane: east 0 / west 512;
  // y-plane: south 256 / north 768), then relative to the view
  let ang = b.xPlane ? (sgnD > 0 ? sgnL * A : 512 - sgnL * A) : (sgnD > 0 ? 256 - sgnL * A : 768 + sgnL * A);
  let rel = ((ang - paq) % 1024 + 1024) % 1024; if (rel > 512) rel -= 1024;
  let x;
  if (cfg.mode === 'float') x = exactCol(rel);
  else { const i = Math.floor(rel), f = rel - i;                       // a quarter-unit table, interpolated
    x = Math.round(16 * (exactCol(i) + f * (exactCol(i + 1) - exactCol(i)))) / 16; }
  return { x };
}
// ---- the SEAMLOG chains as built / SEAMLOG512 (eighth units; see build/seamsim.mjs): -> { c, s } the rounded column and the side the exact one lies on ----
const S2S = 64, S2U = 2048, S2Q8 = 188;
const s2LgM = [...Array(64)].map((_, j) => Math.min(S2S - 1, Math.round(S2S * Math.log2((128 + j * 2 + 0.5) / 128))));
const s2At8 = [...Array(256)].map((_, i) => Math.min(255, Math.round(Math.atan(2 ** (-i / S2S)) / (2 * Math.PI) * S2U)));
const s2C8 = [], s2F8 = [];
for (let o = 0; o <= S2Q8; o++) { const ex = CTR + Math.tan(o / S2U * 2 * Math.PI) / TANHALF * CTR, c = Math.min(NLOG - 1, Math.round(ex)); s2C8.push(c); s2F8.push(ex < c ? -1 : ex > c ? 1 : 0); }
const logq = v => { const e = 31 - Math.clz32(v); const m = e >= 7 ? v >> (e - 7) : v << (7 - e); return (e + 1) * S2S + s2LgM[(m >> 1) - 64]; };
const tOf = lam => { let y = 0; while (lam >= 256) { lam -= S2S; y++; if (y >= 8) return 0; } return s2At8[lam] >> y; };
const fT512 = [...Array(256)].map((_, i) => Math.round(512 * (Math.log2(1 + (i + .5) / 256) - (i + .5) / 256)));
const R512 = v => { const e = 31 - Math.clz32(v); const ix = e >= 8 ? (v >> (e - 8)) & 255 : (v << (8 - e)) & 255; return 512 * e + 2 * ix + fT512[ix]; };
const TAB = [...Array(129)].map((_, k) => Math.min(255, Math.round(Math.atan(2 ** (-k / 32)) / (2 * Math.PI) * S2U)));
const DI = [...Array(128)].map((_, k) => TAB[k] - TAB[k + 1]);
const t512 = mu => { let k = mu >> 4, q = mu & 15, n = 0; while (k >= 128) { k -= 32; n++; } if (n >= 8) return 0; return (TAB[k] - Math.round(DI[k] * q / 16)) >> n; };
function chain(kind, b, px, py, paq) {
  const yp = !b.xPlane, along = yp ? px : py, out = yp ? py : px, Dv = b.pl * 256 - out, D = Math.abs(Dv); if (D === 0) return null;
  const Lv = b.k * 256 - along, Lm = Math.abs(Lv), theta0 = yp ? (Dv > 0 ? 512 : 1536) : (Dv > 0 ? 0 : 1024);
  const sg = (yp ? (Dv > 0 ? -Lv : Lv) : (Dv > 0 ? Lv : -Lv)) >= 0 ? 1 : -1;
  let A; if (Lm === 0) A = 0; else if (kind === 'new') { const lam = R512(Lm) - R512(D); A = lam >= 0 ? 512 - t512(lam) : t512(-lam); }
  else { const lam = logq(Lm) - logq(D); A = lam >= 0 ? 512 - tOf(lam) : tOf(-lam); }
  const w = theta0 + sg * A - paq * 2, ow = ((w + 1024) % S2U + S2U) % S2U - 1024, a = Math.abs(ow); if (a > S2Q8) return null;
  return ow >= 0 ? { c: s2C8[a], s: s2F8[a], ow } : { c: NLOG - 1 - s2C8[a], s: -s2F8[a], ow };
}
const bandHold = (c, s, prev) => { for (let i = prev.length - 1; i >= 0; i--) { const d = prev[i] - c; if (d === 0 || d === s) return prev[i]; } return c; };
const hold = (FH, plo, prev) => {   // the engine's hysteresis: last frame's line within (FH-1, FH+1) stands
  for (let i = prev.length - 1; i >= 0; i--) if (((prev[i] - FH) & 255) < 2) return prev[i];
  return FH + (plo >= 128 ? 1 : 0);
};

// ---------------- trajectories ----------------
const MOVE = 12;   // 1/256 cells a frame: WALKF, 3 x MOVE_STEP 64 >> 4
function trajectories(g, n) {
  const st = LEVEL_START[n]; const out = [];
  if (!st) return out;
  let [px, py, pa] = Array.isArray(st) ? st : [st.px ?? st[0], st.py ?? st[1], st.pa ?? st[2]];
  if (px === undefined) return out;
  const spin = []; for (let f = 0; f < 86; f++) spin.push({ px, py, paq: ((pa + 3 * f) & 255) * 4 });
  out.push(['spin', spin]);
  const walk = []; let x = px, y = py, a = pa, leg = 0;
  for (let f = 0; f < 300; f++) {
    walk.push({ px: Math.round(x), py: Math.round(y), paq: (a & 255) * 4 });
    const th = a / 256 * 2 * Math.PI, nx = x + Math.cos(th) * MOVE, ny = y + Math.sin(th) * MOVE;
    const blocked = g.wall(Math.floor((nx + Math.cos(th) * 77) / 256), Math.floor((ny + Math.sin(th) * 77) / 256));
    leg += MOVE;
    if (blocked || leg > 5 * 256) { a = (a + 128) & 255; leg = 0; } else { x = nx; y = ny; }
  }
  out.push(['walk', walk]);
  return out;
}

// ---------------- run ----------------
const args = process.argv.slice(2);
const lvArg = args.find(a => /^levels=/.test(a));
const levels = lvArg ? lvArg.slice(7).split(',').map(Number) : LEVEL_IDS.filter(n => LEVEL_START[n]);
const METHODS = {
  'exact, rounded':      { exact: true },
  'current (seamOne)':   { cur: true },
  'opt2 float':          { o2: { mode: 'float' } },
  'opt2 S=64 M=8 A=8':   { o2: { mode: 'q', S: 64, M: 8, A: 8 } },
  'opt2 S=32 M=7 A=4':   { o2: { mode: 'q', S: 32, M: 7, A: 4 } },
  'SEAMLOG as built':    { chain: 'old', hb: true },
  'as built, no hold':   { chain: 'old' },
  'SEAMLOG512, no hold': { chain: 'new' },
  'SEAMLOG512 + hold':   { chain: 'new', hb: true },
  'SEAMLOG512 + guard':  { chain: 'new', guard: true },
  'SEAMLOG512 + fb 0.25': { chain: 'new', fb: 0.25 },
  'SEAMLOG512 + fb 0.5':  { chain: 'new', fb: 0.5 },
  'SEAMLOG512 + fb 0.75': { chain: 'new', fb: 0.75 },
};
const fbSt = {}; const guardSt = {}; const stats = {};
for (const kind of ['spin', 'walk']) for (const m in METHODS) stats[`${kind}|${m}`] = { raw: [], placed: [], back: 0, flips: 0, pairs: 0, still: 0 };
for (const n of levels) {
  let g; try { g = levelGeo(n); } catch (e) { console.error(`level ${n}: ${e.message}`); continue; }
  for (const [kind, traj] of trajectories(g, n)) {
    const prev = {}, lastPlaced = {}, lastX = {}, lastErr = {};
    for (const m in METHODS) { prev[m] = []; lastPlaced[m] = new Map(); lastErr[m] = new Map(); }
    for (const p of traj) {
      const bs = frame(g, p.px, p.py, p.paq);
      const now = {}; for (const m in METHODS) now[m] = [];
      for (const b of bs) {
        for (const [m, cfg] of Object.entries(METHODS)) {
          let FH, plo, xr;
          if (cfg.exact) { FH = Math.floor(b.xs); plo = Math.floor((b.xs - FH) * 256); xr = b.xs; }
          else if (cfg.cur) { const r = seamOneCur(b); if (!r) continue; FH = r.FH; plo = r.plo; xr = FH + plo / 256; }
          else if (cfg.chain) { const r = chain(cfg.chain, b, p.px, p.py, p.paq); if (!r) continue; FH = r.c; plo = 0; xr = r.c; cfg._r = r; }
          else { const r = seamOpt2(b, p.px, p.py, p.paq, cfg.o2); if (!r) continue; FH = Math.floor(r.x); plo = Math.floor((r.x - FH) * 256); xr = r.x; }
          let c = cfg.chain ? (cfg.hb ? bandHold(cfg._r.c, cfg._r.s, prev[m]) : cfg._r.c) : hold(FH, plo, prev[m]);
          if (cfg.fb !== undefined) { const gk = m + b.key, ep = fbSt[gk] ?? 0, xq = Math.round(exactCol(cfg._r.ow / 2) * 4) / 4; c = Math.round(xq + cfg.fb * ep); fbSt[gk] = c - xq; }
          if (cfg.guard) { const gk = m + b.key, g = guardSt[gk]; if (g) { const mv = c - g.c; if (mv !== 0 && g.dir && Math.sign(mv) === -g.dir && Math.abs(mv) <= 1) c = g.c; guardSt[gk] = { c, dir: c !== g.c ? Math.sign(c - g.c) : g.dir }; } else guardSt[gk] = { c, dir: 0 }; }
          now[m].push(c);
          const S = stats[`${kind}|${m}`];
          S.raw.push(xr - b.xs); S.placed.push(c - b.xs);
          const lp = lastPlaced[m].get(b.key), lx = lastX[b.key], le = lastErr[m].get(b.key);
          if (lp !== undefined && lx !== undefined) {
            S.pairs++;
            const dc = c - lp, dx = b.xs - lx;
            if (dc !== 0 && (Math.abs(dx) < 0.05 || Math.sign(dc) !== Math.sign(dx))) S.back++;
            const e = c - b.xs; if (le !== undefined && Math.abs(e) > 0.1 && Math.abs(le) > 0.1 && Math.sign(e) !== Math.sign(le)) S.flips++;
          }
          lastPlaced[m].set(b.key, c); lastErr[m].set(b.key, c - b.xs);
        }
        lastX[b.key] = b.xs;
      }
      for (const m in METHODS) prev[m] = now[m].slice(-HYSN);
    }
  }
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
for (const kind of ['spin', 'walk']) {
  console.log(`\n== ${kind}: error = column - exact column, in columns`);
  console.log('method'.padEnd(22) + 'n'.padStart(6) + ' | raw (before rounding):  bias   mean|e|  p95|e|  max|e| | placed: mean|e|  max|e| | backsteps  sign flips (per 1000 frame-pairs)');
  for (const m in METHODS) {
    const S = stats[`${kind}|${m}`], ab = S.raw.map(Math.abs), pb = S.placed.map(Math.abs);
    if (!S.raw.length) continue;
    const mean = a => a.reduce((t, v) => t + v, 0) / a.length;
    console.log(m.padEnd(22) + String(S.raw.length).padStart(6) + ' |' + mean(S.raw).toFixed(3).padStart(25) + mean(ab).toFixed(3).padStart(9) + q(ab, 0.95).toFixed(2).padStart(8) + Math.max(...ab).toFixed(2).padStart(8) +
      ' |' + mean(pb).toFixed(3).padStart(15) + Math.max(...pb).toFixed(2).padStart(8) + ' |' + (1000 * S.back / Math.max(1, S.pairs)).toFixed(1).padStart(10) + (1000 * S.flips / Math.max(1, S.pairs)).toFixed(1).padStart(12));
  }
}
