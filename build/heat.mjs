// heat.mjs -- full-resolution (160x100) maps over the shimmer test set: where the wall edges land, where the returns are.
import fs from 'fs'; import zlib from 'zlib';
const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (ty, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(ty, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const png = (w, h, rgb) => { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
const RAMP = [[0, 0, 0], [60, 0, 110], [200, 30, 90], [255, 140, 0], [255, 230, 80], [255, 255, 255]];
const col = v => { const x = Math.max(0, Math.min(1, v)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(x)), f = x - i; return RAMP[i].map((c, k) => Math.round(c + (RAMP[i + 1][k] - c) * f)); };
const S = 6;
const render = (grid, max) => { const W = 160 * S, H = 100 * S, rgb = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = grid[(y / S | 0) * 160 + (x / S | 0)], c = col(Math.sqrt(v / max)); rgb.set(c, (y * W + x) * 3); }
  return png(W, H, rgb); };
export const heat = ({ cache, PATHS, mk }) => {
  fs.mkdirSync('build/heat', { recursive: true });
  const fills = mk(), out = {}, html = [];
  for (const [name, fill] of Object.entries(fills)) {
    const edge = new Float64Array(16000), pret = new Float64Array(16000), tret = new Float64Array(16000); let tn = 0, pn = 0;
    for (const [pi, frames] of cache.entries()) { const hotc = process.env.HOT ? process.env.HOT.split(",").map(Number) : null, hseq = [];
      const h = new Array(160), top = new Array(160), pv = new Int8Array(16000).fill(-1), cu = new Int8Array(16000), ln = new Int32Array(16000);
      const prev = new Int32Array(520).fill(-1), cur = new Int32Array(520), len = new Int32Array(520); let first = true;
      for (const f of frames) {
        for (const [a, b, sd] of f.runs) fill(f, a, b, sd, h);
        for (let c = 0; c < 160; c++) { top[c] = 100 - Math.min(h[c], 100); edge[Math.min(99, top[c]) * 160 + c]++; }
        for (let c = 0; c < 160; c++) for (let y = 0; y < 100; y++) { const i = y * 160 + c, v = y >= top[c] ? 1 : 0;
          if (first) { cu[i] = v; ln[i] = 1; } else if (v === cu[i]) ln[i]++; else { if (pv[i] === v && ln[i] <= 8) { pret[i] += 2; pn += 2; if (name === "plain" && y === 38 && c >= 156 && c <= 158) (globalThis.HP ??= {})[pi] = (globalThis.HP[pi] ?? 0) + 2; } pv[i] = cu[i]; cu[i] = v; ln[i] = 1; } }
        for (let tc = 0; tc < 40; tc++) for (let r = 0; r < 13; r++) { let sig = 0;
          for (let j = 0; j < 4; j++) { let v = 8 * r + 8 - top[tc * 4 + j]; v = v < 0 ? 0 : v > 8 ? 8 : v; sig = sig * 9 + v; }
          const i = tc * 13 + r;
          if (first) { cur[i] = sig; len[i] = 1; } else if (sig === cur[i]) len[i]++; else { if (prev[i] === sig && len[i] <= 8) { tn += 2; for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 4; xx++) { const y = r * 8 + yy; if (y < 100) tret[y * 160 + tc * 4 + xx] += 2; } } prev[i] = cur[i]; cur[i] = sig; len[i] = 1; } }
        first = false; if (hotc && name === "plain") hseq.push(h[hotc[0]]); } if (hotc && name === "plain") { const ch = hseq.filter((v, i) => i && v !== hseq[i - 1]).length; if (hseq.some((v,i)=>i&&Math.abs(v-hseq[i-1])>=1&&[60,61,62,63,64].includes(v)&&[60,61,62,63,64].includes(hseq[i-1]))) { const k=hseq.findIndex((v,i)=>i&&v!==hseq[i-1]&&[60,61,62,63,64].includes(v)&&[60,61,62,63,64].includes(hseq[i-1])); console.log("HOTPATH", pi, PATHS[pi].id, PATHS[pi].move, "frame", k, hseq.slice(Math.max(0,k-6),k+10).join(" ")); } if (false) console.log("path", pi, PATHS[pi].id, PATHS[pi].move, "changes", ch, hseq.slice(0, 60).join(" ")); } }
    out[name] = { edge, pret, tret, tn, pn }; }
  // excess returns: each version minus what the exact heights return in the same cell (clamped at 0; the negative mass is reported)
  const ex = out.exact, xs = {};
  for (const [name, o] of Object.entries(out)) { if (name === "exact") continue; xs[name] = {}; for (const k of ["pret", "tret"]) { const g = new Float64Array(16000); let neg = 0, pos = 0; for (let i = 0; i < 16000; i++) { const d = o[k][i] - ex[k][i]; if (d > 0) { g[i] = d; pos += d; } else neg -= d; } xs[name][k] = g; console.log(name.padEnd(7), k, "excess", pos, "(cells below exact:", neg, ")"); } }
  dumpEdge(out); console.log("plain row-38 cols1-3 returns by path:", JSON.stringify(Object.entries(globalThis.HP ?? {}).map(([p, n]) => p + ":" + n + " L" + PATHS[p].id + " " + PATHS[p].move)));
  const mxx = { pret: 1, tret: 1 }; for (const k of ["pret", "tret"]) mxx[k] = Math.max(1, ...Object.values(xs).map(o => [...o[k]].sort((a, b) => a - b)[Math.floor(16000 * 0.999)]));
  for (const [name, o] of Object.entries(xs)) for (const k of ["pret", "tret"]) fs.writeFileSync("build/heat/x" + k + "-" + name.replace("+", "_") + ".png", render(o[k], mxx[k]));
  console.log("excess scale max (99.9th pct):", JSON.stringify(mxx));
  const maxOf = k => { const all = Object.values(out).flatMap(o => [...o[k]].sort((a, b) => a - b)); return Object.values(out).reduce((m, o) => Math.max(m, [...o[k]].sort((a, b) => a - b)[Math.floor(16000 * 0.999)]), 1); };
  const mx = { edge: maxOf('edge'), pret: maxOf('pret'), tret: maxOf('tret') };
  for (const [name, o] of Object.entries(out)) { for (const k of ['edge', 'pret', 'tret']) fs.writeFileSync(`build/heat/${k}-${name.replace('+', '_')}.png`, render(o[k], mx[k]));
    console.log(name.padEnd(8), 'tile returns', o.tn, ' pixel returns', o.pn, ' edge samples', o.edge.reduce((s, v) => s + v, 0)); }
  console.log('scale max (99.9th pct):', JSON.stringify(mx));
};
export const dumpEdge = out => { for (const [n, o] of Object.entries(out)) { const e = []; for (let y = 0; y < 100; y++) for (const c of [0, 1, 2, 3, 4, 5, 156, 157, 158, 159]) if (o.pret[y * 160 + c] > 40) e.push(`(${c},${y})=${o.pret[y * 160 + c]}`); console.log(n, 'hot edge-column pixels:', e.join(' ') || 'none'); } };
