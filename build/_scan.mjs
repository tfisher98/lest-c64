import { accuracy } from './hlooks.mjs';
import * as hx from './hxtest.mjs';
const rows = [];
for (const tc of [0, .15, .3, .5]) for (const dl of [-1.5, -1, -.5, 0, .5, 1]) { const X = hx.hfxBuild(dl, tc); const a = accuracy((d, c) => { const r = hx.hfxLook(X, d, c); return { px: r.px, a: r.a }; }); rows.push([tc, dl, a.mean, a.bias, a.worst]); }
rows.sort((p, q) => p[2] - q[2]);
for (const r of rows.slice(0, 12)) console.log('tc', r[0], 'delta', r[1], 'mean|err|', r[2].toFixed(3), 'bias', r[3].toFixed(3), 'worst', r[4].toFixed(2));
