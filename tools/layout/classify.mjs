// classify.mjs -- which variables of a program may be moved, from how its code names them.
//
//   classifyVariables(vars, sources)  ->  rows
//     vars     [{ name, addr, size, seg, mod }]   every variable of the data segments and zero page (name, address, size, segment, module)
//     sources  [{ name, lines: [string] }]        the program's asm, one entry per module (comments may be present)
//     row      the var plus { refs, zpsave, indexed, lo, hi, plus, mods, verdict, why }
//   refs      instructions and data words that name it
//   zpsave    instructions that would be one byte shorter (and a cycle faster) in zero page: the promotion value. A zero-page form exists for the plain mode, for
//             ,x on all but ldx/stx/cpx/cpy/bit, and for ,y on ldx/stx only; immediates and indirect forms never save
//   indexed   named with ,x / ,y / (name),y
//   lo, hi    how often #<name and #>name are taken (or < / > in a data word). A pair (equal counts) is a full pointer and relocates with the symbol
//   plus      named with an offset name+k: a multi-byte object
//   verdict   FIXED  zero page (owned by the kernal, the IRQ, the C runtime)
//             PAGE   only ONE half of its address is taken (#>name alone): code assumes something about its page, so keep the page
//             ALIGN  indexed and 256 bytes or more: movable, but page-aligned saves a cycle per page crossing (a preference, not a constraint)
//             MOVE   a buffer a layout engine may place anywhere, with its declared size
//
//   summarizeVariables(rows)  ->  { 'DATA/MOVE': { n, bytes, unref, zps }, ... }
const ZPFORM = /^(adc|and|asl|bit|cmp|cpx|cpy|dec|eor|inc|lda|ldx|ldy|lsr|ora|rol|ror|sbc|sta|stx|sty)$/;
const ID = /[A-Za-z_][A-Za-z0-9_]*/g;
const LO = /(#|^)\s*<\s*\(?\s*$/, HI = /(#|^)\s*>\s*\(?\s*$/;

export function classifyVariables(vars, sources) {
  const byName = new Map(vars.map(v => [v.name, v]));
  const info = new Map(vars.map(v => [v.name, { refs: 0, zpsave: 0, indexed: 0, lo: 0, hi: 0, plus: 0, mods: new Set() }]));
  for (const { name: modName, lines } of sources) {
    for (const raw of lines) {
      const t = raw.replace(/;.*$/, '').trim(); if (t === '') continue;
      const body = t.replace(/^[A-Za-z_][A-Za-z0-9_]*:\s*/, '');
      const im = /^([a-z]{3})\s+(.*)$/.exec(body), dm = /^!(byte|word)\s+(.*)$/.exec(body);
      if (!im && !dm) continue;
      const operand = im ? im[2] : dm[2], mn = im ? im[1] : null;
      for (const idm of operand.matchAll(ID)) {
        const name = idm[0]; if (!byName.has(name)) continue;
        const s = info.get(name); s.refs++; s.mods.add(modName);
        const after = operand.slice(idm.index + name.length), before = operand.slice(0, idm.index);
        if (/^\s*\+/.test(after)) s.plus++;
        const xi = /,\s*[xX]\b/.test(after), yi = /,\s*[yY]\b/.test(after);
        if (xi || yi) s.indexed++;
        const pre = before.split(',').at(-1);
        if (LO.test(pre)) s.lo++;
        if (HI.test(pre)) s.hi++;
        if (mn && ZPFORM.test(mn) && !/^[#(]/.test(operand.trim()) && !(yi && !/^(ldx|stx)$/.test(mn)) && !(xi && /^(ldx|stx|cpx|cpy|bit)$/.test(mn))) s.zpsave++;
      }
    }
  }
  return vars.map(v => {
    const s = info.get(v.name); let verdict = 'MOVE'; const why = [];
    if (v.seg === 'ZP') { verdict = 'FIXED'; why.push('zero page'); }
    else if (s.lo !== s.hi) { verdict = 'PAGE'; why.push(`only the ${s.lo > s.hi ? 'low' : 'high'} byte of its address is taken (${s.lo} lo, ${s.hi} hi)`); }
    else if (s.indexed && v.size >= 256) { verdict = 'ALIGN'; why.push('indexed, >= 256 bytes'); }
    if (s.lo && s.lo === s.hi && v.seg !== 'ZP') why.push('pointer (both halves)');
    if (s.indexed && v.seg !== 'ZP') why.push('indexed');
    if (s.plus && v.seg !== 'ZP') why.push('multi-byte');
    return { ...v, refs: s.refs, zpsave: s.zpsave, indexed: s.indexed, lo: s.lo, hi: s.hi, plus: s.plus, mods: [...s.mods], verdict, why: why.join(', ') };
  });
}

export function summarizeVariables(rows) {
  const sum = {};
  for (const r of rows) { const k = `${r.seg}/${r.verdict}`; (sum[k] ??= { n: 0, bytes: 0, unref: 0, zps: 0 }); sum[k].n++; sum[k].bytes += r.size; if (!r.refs) sum[k].unref++; sum[k].zps += r.zpsave; }
  return sum;
}
