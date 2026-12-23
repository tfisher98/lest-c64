// test.mjs -- the layout library on synthetic modules, no emulator and no build needed.   node tools/layout/test.mjs
import assert from 'assert';
import { parseCfgText, classifyVariables, summarizeVariables, promoteZeroPage, groupsOf, loadcopyModule } from './index.mjs';
const L = (...t) => t.map((text, i) => ({ text, src: `t:${i}` }));
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };

ok('parseCfgText: areas, load/run, virtual', () => {
  const c = parseCfgText(`MEMORY {\n  ZP: start = $0002, size = $1a;\n  RAM: start = $3700, size = $6100, file = %O;\n  IMG: start = $0, size = $1000, virtual = yes, file = %O;\n  LOW: start = $1140, size = $ac0;\n}\nSEGMENTS {\n  CODE: load = RAM, type = ro;\n  LOWCODE: load = IMG, run = LOW, type = rw, align = $100;\n}\n`);
  assert.equal(c.memory.length, 4); assert.equal(c.memory[2].virtual, true); assert.equal(c.memory[1].file, '%O');
  const lc = c.segments.find(s => s.name === 'LOWCODE'); assert.equal(lc.load, 'IMG'); assert.equal(lc.run, 'LOW'); assert.equal(lc.align, 256);
  assert.equal(c.memory[1].start, 0x3700);
});

const vars = [
  { name: 'hot', addr: 0x9000, size: 1, seg: 'BSS', mod: 'a' }, { name: 'warm', addr: 0x9001, size: 2, seg: 'BSS', mod: 'a' }, { name: 'ptrd', addr: 0x9003, size: 1, seg: 'BSS', mod: 'a' },
  { name: 'cold', addr: 0x9004, size: 1, seg: 'BSS', mod: 'a' }, { name: 'tbl', addr: 0x9005, size: 4, seg: 'BSS', mod: 'a' }, { name: 'zpv', addr: 0x30, size: 1, seg: 'ZP', mod: 'zeropage' },
];
const src = [{ name: 'a', lines: [
  '\tlda hot', '\tsta hot', '\tinc hot', '\tlda hot', '\tlda warm', '\tsta warm+1',
  '\tlda #<ptrd', '\tldx #>ptrd',                  // a full pointer: both halves
  '\tlda #>cold',                                   // only the high byte: a page assumption
  '\tlda tbl,x', '\tlda #<(tbl+1)', '\tlda zpv',
] }];
const rows = classifyVariables(vars, src);
const row = n => rows.find(r => r.name === n);
ok('classify: zpsave, pointers, page assumptions, zero page', () => {
  assert.equal(row('hot').zpsave, 4); assert.equal(row('hot').verdict, 'MOVE');
  assert.equal(row('warm').plus, 1);
  assert.equal(row('ptrd').lo, 1); assert.equal(row('ptrd').hi, 1); assert.equal(row('ptrd').verdict, 'MOVE');
  assert.equal(row('cold').verdict, 'PAGE');
  assert.equal(row('tbl').indexed, 1); assert.equal(row('zpv').verdict, 'FIXED');
  assert.ok(summarizeVariables(rows)['BSS/MOVE'].n >= 3);
});

const mkMods = () => {
  const a = { name: 'a', chunks: new Map([['BSS', L('hot:', '\t!fill 1, 0', 'warm:', '\t!fill 2, 0', 'ptrd:', '\t!fill 1, 0', 'cold:', '\t!res 1', 'tbl:', '\t!fill 4, $00')]]), order: ['BSS'] };
  const zb = { name: 'zerobss', chunks: new Map([['INIT', L('zerobss:', '\tlda #0', '\trts\t;@zpinit')]]), order: ['INIT'] };
  return [a, zb];
};
ok('groupsOf: label groups with their size lines', () => {
  const g = groupsOf(mkMods()[0].chunks.get('BSS'));
  assert.deepEqual(g.map(x => [x.names[0], x.size]), [['hot', 1], ['warm', 2], ['ptrd', 1], ['cold', 1], ['tbl', 4]]);
});
ok('promoteZeroPage: ranks by saves per byte, fits the pool, rewrites the chunk, hooks zerobss', () => {
  const mods = mkMods();
  const r = promoteZeroPage(mods, rows, { pool: [0x1e, 0x1f, 0x20, 0x40] }, {});
  const names = r.promoted.map(c => c.names[0]);
  assert.ok(names.includes('hot'), 'hot (4 sites on 1 byte) is promoted'); assert.ok(!names.includes('cold'), 'a page assumption is never promoted');
  const bss = mods[0].chunks.get('BSS').map(l => l.text).join('\n');
  assert.ok(!/^hot:/m.test(bss) && /moved to zero page/.test(bss), 'the group left the BSS chunk');
  const eq = r.extra.chunks.get('ZEROPAGE').map(l => l.text).join('\n'); assert.match(eq, /^hot = \$[0-9a-f]{2}/m);
  const init = r.extra.chunks.get('INIT').map(l => l.text).join('\n'); assert.match(init, /^zpinit:/m); assert.match(init, /sta \$[0-9a-f]{2},x/);
  assert.match(mods[1].chunks.get('INIT').map(l => l.text).join('\n'), /jmp zpinit/);
  // contiguous runs: $1e-$20 is a run of 3, $40 a run of 1: a 2-byte variable cannot go to $40
  for (const c of r.promoted) assert.ok(c.size === 1 || (c.addr >= 0x1e && c.addr + c.size <= 0x21));
});
ok('promoteZeroPage: nothing to promote leaves the modules alone and the hook is not required', () => {
  const mods = mkMods(); mods[1].chunks.get('INIT')[2].text = '\trts';
  const r = promoteZeroPage(mods, rows, { pool: [] }, {});
  assert.equal(r.promoted.length, 0); assert.match(mods[0].chunks.get('BSS')[0].text, /hot:/);
});
ok('loadcopyModule: a table entry per segment, scratch names configurable', () => {
  const m = loadcopyModule([{ name: 'LOWCODE' }, { name: 'HICODE' }], { ptr: ['p1', 'p2'], tmp: ['t1', 't2'] });
  const t = m.chunks.get('INIT').map(l => l.text).join('\n');
  assert.match(t, /^copyimg:/m); assert.match(t, /sta p1\+1/); assert.match(t, /cpx #12/); assert.match(t, /__LOWCODE_LOAD__, __LOWCODE_RUN__/); assert.match(t, />__HICODE_SIZE__, <__HICODE_SIZE__/);
});
console.log(`layout library: ${n} tests passed`);
