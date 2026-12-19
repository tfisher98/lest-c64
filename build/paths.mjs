// paths.mjs -- shimmer.mjs's path list, verbatim (the generator's RNG runs through every level in order), exported
import { fileURLToPath } from 'url';
const lv = await import(new URL('../src/levels.mjs', import.meta.url).href);
const PER = 12;
const SEED = 0x1e57;
const rng = (s => () => { s = (s * 1103515245 + 12345) >>> 0; return s / 2 ** 32; })(SEED);
const hx = v => Math.round(v * 256).toString(16).padStart(4, '0');
const MOVES = [{ move: 'fwd', step: 3, bench: 80, turn: 0 }, { move: 'left', step: 2, bench: 100, turn: -64 },
  { move: 'right', step: 2, bench: 100, turn: 64 }];
export const PATHS = [];
for (const id of lv.SHIP_LEVEL_IDS) {
  const M = lv.mapOf(id), rows = Array.isArray(M) ? M : String(M).split('\n');
  const H = rows.length, W = rows[0].length;
  const wall = (x, y) => y < 0 || y >= H || x < 0 || x >= W || rows[y][x] === '#';
  const exits = new Set((lv.exitsOf(id) ?? []).map(([x, y]) => `${Math.floor(x)},${Math.floor(y)}`));
  const clear = (x, y) => {
    if (exits.has(`${Math.floor(x)},${Math.floor(y)}`)) return false;
    for (let cy = Math.floor(y - 1); cy <= Math.floor(y + 1); cy++) for (let cx = Math.floor(x - 1); cx <= Math.floor(x + 1); cx++) {
      if (!wall(cx, cy)) continue;
      const dx = Math.max(cx - x, 0, x - cx - 1), dy = Math.max(cy - y, 0, y - cy - 1);
      if (Math.hypot(dx, dy) < 0.3) return false;
    }
    return true;
  };
  let got = 0, tries = 0;
  while (got < PER && tries++ < 20000) {
    const mv = MOVES[(got >> 1) % MOVES.length];
    const x = Math.round((1 + rng() * (W - 2)) * 16) / 16, y = Math.round((1 + rng() * (H - 2)) * 16) / 16;
    const pa = (rng() < 0.5 ? Math.floor(rng() * 256) : (Math.floor(rng() * 4) * 64 + Math.floor(rng() * 9) - 4 + 256) % 256), a = (pa + mv.turn) / 256 * 2 * Math.PI;
    const len = mv.bench * mv.step * 4 / 256;
    let ok = true;
    for (let t = 0; t <= len + 0.05 && ok; t += 1 / 16) ok = clear(x + t * Math.cos(a), y + t * Math.sin(a));
    if (!ok) continue;
    const set = `level=${id} mode=walkf${mv.move === 'fwd' ? '' : ' move=' + mv.move} step=${mv.step} bench=${mv.bench} ` +
      `px=${hx(x)} py=${hx(y)} pa=${pa.toString(16).padStart(2, '0')} angfreeze=1${id === 9 ? ' svfreeze=1 noshock=1' : ''}`;
    PATHS.push({ id, set, half: got % 2 ? 'B' : 'A', move: mv.move, x, y, pa, step: mv.step, bench: mv.bench, turn: mv.turn });
    got++;
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  PATHS.forEach((p, i) => { if (!process.argv[2] || p.id === +process.argv[2]) console.log(i, p.half, p.set); });
}
