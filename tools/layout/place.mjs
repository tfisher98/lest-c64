// place.mjs -- placement of code pieces into memory pools under constraints.
//
//   planPlacement({ pieces, regions, slack })  ->  { assign, used, free, report }
//   applyPlacement(mods, assign, { seg })      moves the chosen modules' `seg` chunks into the segments of the regions they were assigned to
//
// A PIECE is a chunk of one module (the module's code, `mod:CODE`) with its size in bytes (from a link of the unmodified layout) and the REGIONS it may go to, in order of preference
// (`allow`): the constraint. A region is a segment the memory configuration defines, with the room its memory area has. The home region (the segment the piece is in already) is
// always allowed and always last. Whether a piece may go to a region is the caller's knowledge (here: code that never runs while the KERNAL ROM is mapped over $c000-$ffff may live
// under it); the engine only packs: best fit decreasing, biggest piece first into the first of its regions with room, so that what stays at home is as small as it can be.
//
// A piece is the unit the assembler keeps in one run of bytes: a branch to a label in another piece must reach it (the assembler says so when it does not), and the code of a piece
// must not fall through into the code of the next. Pieces of one `group` go to the same region (a caller that knows two modules branch into each other says so).
export function planPlacement({ pieces, regions, slack = 0 }) {
  const free = new Map(regions.map(r => [r.name, r.capacity]));
  const home = p => p.home ?? 'home';
  const groups = new Map();
  for (const p of pieces) { const k = p.group ?? p.id; (groups.get(k) ?? groups.set(k, []).get(k)).push(p); }
  const units = [...groups.values()].map(ps => ({ ps, size: ps.reduce((s, p) => s + p.size, 0), allow: ps.map(p => p.allow ?? []).reduce((a, b) => a.filter(r => b.includes(r))) }));
  units.sort((a, b) => b.size - a.size);
  const assign = new Map(), report = [];
  for (const u of units) {
    let got = null;
    for (const r of u.allow) if (free.has(r) && free.get(r) >= u.size + slack) { got = r; break; }
    for (const p of u.ps) assign.set(p.id, got ?? home(p));
    if (got) free.set(got, free.get(got) - u.size);
    report.push(`${u.ps.map(p => p.id).join('+').padEnd(26)} ${String(u.size).padStart(6)} B  ${got ?? `stays (${u.allow.length ? 'no room in ' + u.allow.join(', ') : 'no region allowed'})`}`);
  }
  const used = new Map(regions.map(r => [r.name, r.capacity - free.get(r.name)]));
  return { assign, used, free, report };
}

// The procedures of a chunk: the module format's markers, `name:\t; .proc name` up to `; .endproc` (what the C translation of the original leaves). -> [{ name, from, to }] line indices, both inclusive.
export function procBlocks(lines) {
  const out = []; let cur = null;
  lines.forEach((l, i) => {
    const m = cur ? null : /^([A-Za-z_][A-Za-z0-9_]*):\t; \.proc (\S+)/.exec(l.text);
    if (m) cur = { name: m[1], from: i };
    else if (cur && /; \.endproc/.test(l.text)) { cur.to = i; out.push(cur); cur = null; }
  });
  return out;
}

// mods: [{ name, chunks: Map(seg -> lines), order }]; assign: Map(id -> region segment name | 'home'), id = 'mod:seg' (the whole chunk) or 'mod:seg:proc' (one procedure of it). A piece assigned to a region
// is appended to the module's chunk of that segment; its lines leave the home chunk. Returns the number of pieces moved.
export function applyPlacement(mods, assign, { seg = 'CODE' } = {}) {
  let moved = 0;
  const put = (m, to, lines) => { if (m.chunks.has(to)) m.chunks.get(to).push(...lines); else { m.chunks.set(to, lines); m.order.push(to); } };
  for (const m of mods) {
    const home = m.chunks.get(seg); if (!home) continue;
    const whole = assign.get(`${m.name}:${seg}`);
    if (whole && whole !== seg && whole !== 'home') { put(m, whole, home); m.chunks.set(seg, []); moved++; continue; }
    const take = new Set(), dest = new Map();
    for (const b of procBlocks(home)) { const to = assign.get(`${m.name}:${seg}:${b.name}`); if (to && to !== seg && to !== 'home') { dest.set(b, to); for (let k = b.from; k <= b.to; k++) take.add(k); moved++; } }
    if (!take.size) continue;
    for (const [b, to] of dest) put(m, to, home.slice(b.from, b.to + 1));
    m.chunks.set(seg, home.filter((_, k) => !take.has(k)));
  }
  return moved;
}
