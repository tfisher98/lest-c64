// zp-promote.mjs -- layout pass 1: ZERO-PAGE PROMOTION of uninitialised variables.
//
// It works on the modules' SOURCE LINES before they are assembled (the method of compact.mjs: rewrite the source, let the assembler resolve every label).
//
//   promoteZeroPage(mods, rows, zp, opts)  ->  { extra, promoted, report }
//     mods   [{ name, chunks: Map(segment -> [{ text, src }]), order }]   the program's modules, split into segment chunks (mutated: promoted lines leave their chunk)
//     rows   classify.mjs's rows for the unmodified build (refs, zpsave, lo/hi, verdict per variable)
//     zp     { pool: [free zero-page bytes] }   what the engine may hand out (be conservative: see the program's own zero-page map)
//     opts   { maxSize = 8     largest variable considered
//              exclude = []    names never promoted
//              weights = null  { name: cycles a frame saved if the variable is in zero page } from a profile (tools/zpprofile.mjs in the program): the ranking is the weight per byte (the number of
//                              instruction sites is the tie-break); without it, the sites per byte
//              bss = 'BSS'     the segment that holds uninitialised variables
//              zeroPage = 'ZEROPAGE', init = 'INIT'   the segments the generated module's equates and clearing code go in
//              hook = { module: 'zerobss', marker: ';@zpinit', text: '\tjmp zpinit' }
//                              the startup routine that clears the BSS ends in an instruction carrying `marker`; when anything was promoted that line is replaced by
//                              `text`, which must run the generated `zpinit` and return }
//   extra  the generated module (equates `name = $xx` in the zero-page segment; `zpinit` clearing the promoted bytes in the init segment); the caller appends it to mods
//
// A BSS variable is a group of label lines followed by one `!res N` or `!fill N, 0`. A group is promoted when it is MOVE (no page assumption), nobody takes its
// address (#<name / #>name), at least one instruction gets shorter, and it fits. Candidates are ranked by instructions saved per byte of zero page and packed best-fit
// into the pool's contiguous runs. NOT touched: initialised data (it would need its load-time values in zero page), anything with an address taken or an unbalanced
// half (code builds a pointer or assumes a page).
const hx2 = a => '$' + a.toString(16).padStart(2, '0');

// the BSS chunk of a module as variable groups: [{ names, size, from, to }] (line index range, inclusive)
export const groupsOf = lines => {
  const gs = []; let names = [], from = -1;
  lines.forEach((l, i) => {
    const t = l.text.replace(/;.*$/, '').trim();
    const lm = /^([A-Za-z_][A-Za-z0-9_]*):$/.exec(t);
    if (lm) { if (!names.length) from = i; names.push(lm[1]); return; }
    const rm = /^!(?:res|fill)\s+([0-9]+)(?:\s*,\s*(?:\$00|0))?\s*$/.exec(t);
    if (rm && names.length) { gs.push({ names, size: +rm[1], from, to: i }); names = []; return; }
    if (t !== '') names = [];                       // anything else ends a group that never got its size line
  });
  return gs;
};

export function promoteZeroPage(mods, rows, zp, opts = {}) {
  const maxSize = opts.maxSize ?? 8, exclude = new Set(opts.exclude ?? []), bss = opts.bss ?? 'BSS', zpSeg = opts.zeroPage ?? 'ZEROPAGE', initSeg = opts.init ?? 'INIT';
  const weights = opts.weights ?? null;
  const hook = { module: 'zerobss', marker: ';@zpinit', text: '\tjmp zpinit', ...(opts.hook ?? {}) };
  const report = [];
  const byName = new Map(rows.map(r => [r.name, r]));
  const cands = [];
  for (const m of mods) {
    const chunk = m.chunks.get(bss); if (!chunk) continue;
    for (const g of groupsOf(chunk)) {
      const rs = g.names.map(n => byName.get(n));
      if (rs.some(r => !r)) continue;
      if (g.size < 1 || g.size > maxSize) continue;
      if (g.names.some(n => exclude.has(n))) continue;
      if (rs.some(r => r.verdict !== 'MOVE' || r.lo || r.hi)) continue;               // a page assumption, or an address taken
      const saves = Math.max(...rs.map(r => r.zpsave));
      if (saves < 1) continue;
      const weight = weights ? Math.max(...g.names.map(n => weights[n] ?? 0)) : 0;
      cands.push({ mod: m.name, chunk, names: g.names, size: g.size, from: g.from, to: g.to, saves, weight, refs: Math.max(...rs.map(r => r.refs)), density: (weights ? weight + 0.001 * saves : saves) / g.size });
    }
  }
  cands.sort((a, b) => b.density - a.density || b.saves - a.saves || (a.names[0] < b.names[0] ? -1 : 1));
  const runs = []; for (const a of [...zp.pool].sort((x, y) => x - y)) { const r = runs.at(-1); if (r && r.end === a) r.end = a + 1; else runs.push({ start: a, end: a + 1, next: a }); }
  const promoted = [];
  for (const c of cands) {
    const run = runs.filter(r => r.end - r.next >= c.size).sort((a, b) => (a.end - a.next) - (b.end - b.next))[0];   // best fit: the smallest run that holds it
    if (!run) continue;
    c.addr = run.next; run.next += c.size; promoted.push(c);
  }
  report.push(`zero page: ${zp.pool.length} pool bytes in ${runs.length} runs; ${promoted.length} variables promoted (${promoted.reduce((s, c) => s + c.size, 0)} bytes), of ${cands.length} candidates`);
  report.push(`  instructions shortened: ${promoted.reduce((s, c) => s + c.saves, 0)} (one byte and one cycle each)` + (weights ? `; weighted by the profile: ${promoted.reduce((s, c) => s + c.weight, 0).toFixed(0)} cycles a frame saved` : ''));
  for (const c of promoted) report.push(`  ${hx2(c.addr)}  ${c.names.join('/').padEnd(30)} ${String(c.size).padStart(2)} B  ${String(c.saves).padStart(3)} sites${weights ? `  ${c.weight.toFixed(1).padStart(7)} cycles/frame` : ''}`);
  // remove the groups from their chunks, back to front so the indices stay valid, leaving a comment
  const byChunk = new Map();
  for (const c of promoted) (byChunk.get(c.chunk) ?? byChunk.set(c.chunk, []).get(c.chunk)).push(c);
  for (const [chunk, cs] of byChunk) for (const c of cs.sort((a, b) => b.from - a.from)) chunk.splice(c.from, c.to - c.from + 1, { text: `; ${c.names.join(', ')}: ${c.size} byte(s) moved to zero page ${hx2(c.addr)} by the layout engine`, src: 'layout' });
  // the generated module
  const eq = [], ini = [];
  for (const c of promoted) for (const n of c.names) eq.push({ text: `${n} = ${hx2(c.addr)}\t; ${c.size} byte(s), ${c.saves} instruction(s) shortened`, src: 'layout_gen' });
  const put = t => ini.push({ text: t, src: 'layout_gen' });
  put('zpinit:\t\t\t; the BSS clear no longer covers these: clear the promoted zero-page bytes');
  const used = runs.filter(r => r.next > r.start);
  if (used.length) {
    put('\tlda #$00');
    used.forEach((r, i) => { put(`\tldx #${r.next - r.start}`); put(`zpinit_${i}:`); put(`\tsta ${hx2(r.start - 1)},x`); put('\tdex'); put(`\tbne zpinit_${i}`); });
  }
  put('\trts');
  const extra = { name: 'layout_gen', path: '(generated)', chunks: new Map([[zpSeg, eq], [initSeg, ini]]), order: [zpSeg, initSeg] };
  if (promoted.length) {
    const zb = mods.find(m => m.name === hook.module); let hooked = false;
    for (const l of zb?.chunks.get(initSeg) ?? []) if (l.text.includes(hook.marker)) { l.text = hook.text + '\t' + hook.marker; hooked = true; }
    if (!hooked) throw new Error(`layout: module ${hook.module} has no ${hook.marker} hook`);
  }
  return { extra, promoted, report };
}
