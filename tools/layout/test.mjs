// test.mjs -- the layout library on synthetic modules, no emulator and no build needed.   node tools/layout/test.mjs
import assert from 'assert';
import { parseCfgText, classifyVariables, summarizeVariables, promoteZeroPage, groupsOf, loadcopyModule, planPlacement, applyPlacement, procBlocks } from './index.mjs';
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
ok('promoteZeroPage: a profile (weights) ranks by cycles saved per byte, not by sites', () => {
  const pool = [0x1e, 0x1f];      // room for hot (1 byte) or warm (2 bytes), not both
  const stat = promoteZeroPage(mkMods(), rows, { pool }, {});
  assert.ok(stat.promoted.map(c => c.names[0]).includes('hot'), 'by sites per byte hot comes first');
  const r = promoteZeroPage(mkMods(), rows, { pool }, { weights: { warm: 1000, hot: 1 } });
  assert.deepEqual(r.promoted.map(c => c.names[0]), ['warm']);
  assert.match(r.report.join('; '), /weighted by the profile/);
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
ok('planPlacement: biggest first into the first region with room, constraints, groups, slack', () => {
  const pieces = [{ id: 'a:CODE', size: 3000, allow: ['HI', 'LO'] }, { id: 'b:CODE', size: 2000, allow: ['HI'] }, { id: 'c:CODE', size: 900, allow: ['HI', 'LO'] }, { id: 'd:CODE', size: 500, allow: [] },
    { id: 'e:CODE', size: 700, allow: ['HI'], group: 'ef' }, { id: 'f:CODE', size: 600, allow: ['HI', 'LO'], group: 'ef' }];
  const r = planPlacement({ pieces, regions: [{ name: 'HI', capacity: 4096 }, { name: 'LO', capacity: 1000 }], slack: 0 });
  assert.equal(r.assign.get('a:CODE'), 'HI');           // 3000 fits HI (1096 left)
  assert.equal(r.assign.get('b:CODE'), 'home');         // 2000 allowed in HI only, which no longer has room
  assert.equal(r.assign.get('c:CODE'), 'HI');           // 900 still fits HI (196 left)
  assert.equal(r.assign.get('d:CODE'), 'home');         // no region allowed
  assert.equal(r.assign.get('e:CODE'), 'home'); assert.equal(r.assign.get('f:CODE'), 'home');   // the group (1300, allowed in HI only: the common choice) does not fit what is left of HI
  assert.equal(r.free.get('HI'), 196); assert.equal(r.used.get('HI'), 3900);
  const s = planPlacement({ pieces: [{ id: 'x:CODE', size: 1000, allow: ['HI'] }], regions: [{ name: 'HI', capacity: 1010 }], slack: 16 });
  assert.equal(s.assign.get('x:CODE'), 'home');      // the slack is kept free
});
ok('applyPlacement: the chunk moves to the region segment, the home chunk is left empty', () => {
  const mk = n => ({ name: n, chunks: new Map([['CODE', L('	nop', '	rts')]]), order: ['CODE'] });
  const mods = [mk('a'), mk('b')];
  const moved = applyPlacement(mods, new Map([['a:CODE', 'HCODE'], ['b:CODE', 'home']]));
  assert.equal(moved, 1); assert.equal(mods[0].chunks.get('CODE').length, 0); assert.equal(mods[0].chunks.get('HCODE').length, 2); assert.deepEqual(mods[0].order, ['CODE', 'HCODE']);
  assert.equal(mods[1].chunks.get('CODE').length, 2);
});
ok('procBlocks and applyPlacement on single procedures', () => {
  const lines = L('; glue', 'f:\t; .proc f', '\tjsr g', '\trts', '; .endproc', 'g:\t; .proc g', '\trts', '; .endproc', 'h: nop');
  const b = procBlocks(lines); assert.deepEqual(b.map(x => [x.name, x.from, x.to]), [['f', 1, 4], ['g', 5, 7]]);
  const m = { name: 'm', chunks: new Map([['CODE', lines]]), order: ['CODE'] };
  assert.equal(applyPlacement([m], new Map([['m:CODE:g', 'HCODE'], ['m:CODE:f', 'home']])), 1);
  assert.equal(m.chunks.get('CODE').length, 6); assert.equal(m.chunks.get('HCODE').length, 3); assert.match(m.chunks.get('HCODE')[0].text, /^g:/);
  assert.ok(m.chunks.get('CODE').some(l => /jsr g/.test(l.text)) && !m.chunks.get('CODE').some(l => /^g:/.test(l.text)));
});
console.log(`layout library: ${n} tests passed`);
