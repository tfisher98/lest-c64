// hmodel.mjs -- an offline model of the height pipeline: per column, the face a ray hits and its distance, the
// height lookup (the 10 cos groups of upstream main, or the log/exp lookup of the height series), and interpSpan's
// Bresenham between a span's end columns. Level maps from src/levels.mjs; poses from a recording or a path.
//
// The lookup arithmetic is copied from src/build-iray.mjs (hBuild, hK, hJofY, HZBASE, HZSHIFT and the old
// hTab), so what it computes is what the build tables hold.
const lv = await import(new URL('../src/levels.mjs', import.meta.url).href);

export const NLOG = 160, FOV = 47, CTR = (NLOG - 1) / 2, TANHALF = Math.tan((FOV / 2) / 256 * 2 * Math.PI);
export const rayOffQ = [], cosCorr = [], hCos = [];
for (let c = 0; c < NLOG; c++) {
  const camX = (c - CTR) / CTR * TANHALF;
  rayOffQ.push(Math.round(Math.atan(camX) / (2 * Math.PI) * 1024));
  cosCorr.push(Math.min(255, Math.round(256 / Math.sqrt(1 + camX * camX))));
  hCos.push(1 / Math.sqrt(1 + camX * camX));
}

// ---- the old lookup: 10 groups of cos, one table of rows each ----
const HGROUPS = 10;
const ccLo = Math.min(...cosCorr), ccHi = Math.max(...cosCorr);
const hGrpOf = cosCorr.map(v => Math.min(HGROUPS - 1, Math.floor((v - ccLo) / (ccHi - ccLo + 1e-9) * HGROUPS)));
const hRep = [...Array(HGROUPS)].map((_, g) => { const m = cosCorr.filter((_, i) => hGrpOf[i] === g);
  return m.length ? Math.round((Math.min(...m) + Math.max(...m)) / 2) : ccLo; });
const oJofY = y => y < 128 ? y : y < 192 ? 128 + ((y - 128) << 1) : y < 224 ? 256 + ((y - 192) << 3) : 512 + ((y - 224) << 4);
const oBASE = i => i < 4 ? i * 32 : i < 8 ? 128 + (i - 4) * 16 : i < 16 ? 192 + (i - 8) * 4 : 224 + (i - 16) * 2;
const oSHIFT = i => i < 4 ? 3 : i < 8 ? 4 : i < 16 ? 6 : 7;
const oTab = [];
for (let g = 0; g < HGROUPS; g++) { oTab.push([]); for (let y = 0; y < 256; y++)
  oTab[g].push(Math.max(0, Math.min(254, Math.round(2816 / (Math.max(1, oJofY(y)) * hRep[g] / 256))))); }
export const heightOld = (d256, c) => {
  const H = d256 >> 8, Lo = d256 & 255, y = oBASE(H) | (Lo >> oSHIFT(H));
  return oTab[hGrpOf[c]][y];
};

// ---- the log / exp lookup (HZ5, HALFC 2) ----
const nJofY = y => y < 64 ? y : y < 96 ? 64 + (y - 64) * 2 : y < 128 ? 128 + (y - 96) * 4 : y < 160 ? 256 + (y - 128) * 8 : 512 + (y - 160) * 16;
const nBinW = y => y < 64 ? 1 : y < 96 ? 2 : y < 128 ? 4 : y < 160 ? 8 : 16;
const nBASE = i => i < 2 ? i * 32 : i < 4 ? 64 + (i - 2) * 16 : i < 8 ? 96 + (i - 4) * 8 : i < 16 ? 128 + (i - 8) * 4 : 160 + (i - 16) * 2;
const nSHIFT = i => i < 2 ? 3 : i < 4 ? 4 : i < 8 ? 5 : i < 16 ? 6 : 7;
const HROWS = 176, HC_RES = 2;
const H_SAT = Math.log2(2816 / 254), H_LC = Math.log2(Math.min(...hCos));
const hBuild = S => {
  const k0 = H_SAT + H_LC - 1 / S;
  const cof = hCos.map(v => Math.round(HC_RES * S * (Math.log2(v) - H_LC)));
  const log = [...Array(HROWS)].map((_, y) => { const lo = nJofY(y), w = nBinW(y);
    return Math.max(0, Math.round(S * ((Math.log2(lo + w / 4) + Math.log2(lo + 3 * w / 4)) / 2 - k0 + H_LC) - 0.25)); });
  const exp = [...Array(256)].map((_, k) => Math.max(1, Math.min(254, Math.round(2816 / 2 ** (k / S + k0)))));
  return { S, cof, log, exp, top: Math.max(...log) + Math.ceil(Math.max(...cof) / HC_RES) + 1 };
};
export let HL;
for (let S = 60; ; S -= 0.05) { HL = hBuild(S); if (HL.top <= 255) break; }
export const heightNew = (d256, c) => {
  const H = d256 >> 8, Lo = d256 & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), C = (Lo >> (sh - 1)) & 1;
  return HL.exp[HL.log[y] + ((HL.cof[c] + C + 1) >> 1)];
};
export const heightExact = (d256, c) => Math.min(254, Math.round(2816 * 8 / (Math.max(1, d256) * hCos[c])));

// ---- the level: wall cells and the contiguous face runs ----
export const loadLevel = (id, mirror = false) => {
  const M = lv.mapOf(id), rows0 = Array.isArray(M) ? M : String(M).split('\n'), rows = mirror ? rows0.map(r => [...r].reverse().join('')) : rows0;
  const H = rows.length, W = rows[0].length;
  const wall = (x, y) => y < 0 || y >= H || x < 0 || x >= W || rows[y][x] === '#';
  // a face is (cell, side): side 0 = W face (hit moving +x), 1 = E (moving -x), 2 = N (moving +y), 3 = S (moving -y)
  // its run: the cells along the same line whose facing neighbour is open, contiguous
  const runCache = new Map();
  const open = (x, y) => !wall(x, y);
  const faceOpen = (cx, cy, side) => side === 0 ? open(cx - 1, cy) : side === 1 ? open(cx + 1, cy) : side === 2 ? open(cx, cy - 1) : open(cx, cy + 1);
  const runId = (cx, cy, side) => {
    const k = `${cx},${cy},${side}`;
    if (runCache.has(k)) return runCache.get(k);
    let a = side < 2 ? cy : cx;
    const at = n => side < 2 ? [cx, n] : [n, cy];
    const ok = n => { const [x, y] = at(n); return wall(x, y) && faceOpen(x, y, side); };
    while (ok(a - 1)) a--;
    const id = `${side}:${side < 2 ? cx : cy}:${a}`;
    runCache.set(k, id);
    return id;
  };
  return { rows, W, H, wall, runId };
};

// cast one ray: -> { d (cells, along the ray), cx, cy, side } for the first wall cell
export const cast = (L, x0, y0, ang) => {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let cx = Math.floor(x0), cy = Math.floor(y0);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const tdx = dx === 0 ? Infinity : Math.abs(1 / dx), tdy = dy === 0 ? Infinity : Math.abs(1 / dy);
  let tx = dx === 0 ? Infinity : ((dx > 0 ? cx + 1 - x0 : x0 - cx) * tdx);
  let ty = dy === 0 ? Infinity : ((dy > 0 ? cy + 1 - y0 : y0 - cy) * tdy);
  for (let n = 0; n < 200; n++) {
    let t, side;
    if (tx < ty) { t = tx; cx += sx; tx += tdx; side = dx > 0 ? 0 : 1; }
    else { t = ty; cy += sy; ty += tdy; side = dy > 0 ? 2 : 3; }
    if (L.wall(cx, cy)) return { d: t, cx, cy, side };
  }
  return null;
};

// one frame: pose px, py in cells (float), paq the 10-bit angle; lookup = heightOld | heightNew | heightExact
// -> { h: [160 heights], face: [160 run ids], d: [160 distances in 1/256 cell] }
export const frame = (L, px, py, paq, lookup, opt = {}) => {
  const face = [], d256 = [], hit = [], dist = [];
  for (let c = 0; c < NLOG; c++) {
    const q = paq + rayOffQ[c];
    const r = cast(L, px, py, q / 1024 * 2 * Math.PI);
    hit.push(r);
    face.push(r ? L.runId(r.cx, r.cy, r.side) : 'none');
    dist.push(r.d);
    d256.push(Math.min(24 * 256 - 1, Math.max(1, Math.floor(r.d * 256))));
  }
  const h = new Array(NLOG).fill(0);
  // spans: maximal runs of columns on the same face; the end columns are cast, the inside is interpolated
  let a = 0;
  while (a < NLOG) {
    let b = a; while (b + 1 < NLOG && face[b + 1] === face[a]) b++;
    const hA = lookup(d256[a], a), hB = lookup(d256[b], b);
    h[a] = hA; h[b] = hB;
    const dx = b - a;
    if (dx >= 2) {          // interpSpan: err = dx/2, add |dy| a column, a step each time it reaches dx
      const dy = Math.abs(hB - hA), sgn = hB >= hA ? 1 : -1;
      let err = dx >> 1, cur = hA;
      for (let i = a + 1; i < b; i++) { err += dy; while (err >= dx) { err -= dx; cur += sgn; } h[i] = cur; }
    }
    a = b + 1;
  }
  return { h, face, d256, dist };
};

// the recorded pose: zp = [pxL, pxH, pyL, pyH, pa], paF
export const poseOf = r => ({
  x: (r.zp[0] | (r.zp[1] << 8)) / 256, y: (r.zp[2] | (r.zp[3] << 8)) / 256,
  paq: (((r.zp[4] << 8) | r.paF) >> 6) & 1023,
});

// ---- the engine's integer DDA (castRay): 16-bit side distances in 1/256 cell, the tables and rules of the source ----
// ddx = round(256 / |cos q|), ddy = round(256 / |sin q|), clamped to $ffff (the table of build-iray.mjs)
const ddxQ = [], ddyQ = [];
for (let q = 0; q < 1024; q++) {
  const cx = Math.cos(q / 1024 * 2 * Math.PI), sy = Math.sin(q / 1024 * 2 * Math.PI);
  ddxQ.push(Math.min(65535, Math.round(256 / Math.max(1e-3, Math.abs(cx)))));
  ddyQ.push(Math.min(65535, Math.round(256 / Math.max(1e-3, Math.abs(sy)))));
}
const STPX = [1, -1, -1, 1], STPY = [1, 1, -1, -1], FRX = [255, 0, 0, 255], FRY = [255, 255, 0, 0];
// px16, py16: the player's 16-bit position (cell:fraction); q: the 10-bit fine angle
export const castInt = (L, px16, py16, q) => {
  q &= 1023;
  const Q = q >> 8, ddx = ddxQ[q], ddy = ddyQ[q];
  const frX = (px16 & 255) ^ FRX[Q], frY = (py16 & 255) ^ FRY[Q];
  let sdx = (frX * ddx) >> 8, sdy = (frY * ddy) >> 8;
  if ((q & 255) === 0) { if (ddx === 65535) sdx = 65535; if (ddy === 65535) sdy = 65535; }   // cySat: parallel to an axis
  let cx = px16 >> 8, cy = py16 >> 8;
  const sx = STPX[Q], sy = STPY[Q];
  for (let n = 0; n < 400; n++) {
    if (sdx <= sdy) {                       // X step (a tie goes to X)
      cx += sx;
      if (L.wall(cx, cy)) return { d256: sdx, cx, cy, side: sx > 0 ? 0 : 1 };
      sdx = Math.min(65535, sdx + ddx);
    } else {
      cy += sy;
      if (L.wall(cx, cy)) return { d256: sdy, cx, cy, side: sy > 0 ? 2 : 3 };
      sdy = Math.min(65535, sdy + ddy);
    }
  }
  return null;
};

// frameInt: as frame(), with the integer DDA. pose: { px16, py16, paq }. -> { h, face, d256 }
export const frameInt = (L, px16, py16, paq, lookup) => {
  const face = [], d256 = [];
  for (let c = 0; c < NLOG; c++) {
    const r = castInt(L, px16, py16, paq + rayOffQ[c]);
    face.push(r ? L.runId(r.cx, r.cy, r.side) : 'none');
    d256.push(Math.min(24 * 256 - 1, Math.max(1, r.d256)));
  }
  const h = new Array(NLOG).fill(0);
  let a = 0;
  while (a < NLOG) {
    let b = a; while (b + 1 < NLOG && face[b + 1] === face[a]) b++;
    const hA = lookup(d256[a], a), hB = lookup(d256[b], b);
    h[a] = hA; h[b] = hB;
    const dx = b - a;
    if (dx >= 2) {
      const dy = Math.abs(hB - hA), sgn = hB >= hA ? 1 : -1;
      let err = dx >> 1, cur = hA;
      for (let i = a + 1; i < b; i++) { err += dy; while (err >= dx) { err -= dx; cur += sgn; } h[i] = cur; }
    }
    a = b + 1;
  }
  return { h, face, d256 };
};
export const pose16 = r => ({ px16: r.zp[0] | (r.zp[1] << 8), py16: r.zp[2] | (r.zp[3] << 8), paq: (((r.zp[4] << 8) | r.paF) >> 6) & 1023 });
