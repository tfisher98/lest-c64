// cfg.mjs -- parse an ld65 memory configuration: the MEMORY and SEGMENTS blocks, which are a build's layout constraints.
//
//   parseCfg(path)      or      parseCfgText(text)    ->  { memory: [...], segments: [...] }
//     memory   { name, start, size, file, fill, virtual }   `file` is a name or "%O" (the main output); `virtual = yes` (an extension, not ld65's) marks an area
//              that has no address of its own: the load images of segments that run elsewhere (see loadcopy.mjs)
//     segments { name, load, run, type, align, optional }   `load` is the memory area the segment's bytes are stored in, `run` (when it differs) the one it is
//              assembled for and executed from -- ld65's `load = X, run = Y`
import { readFileSync } from 'fs';

export function parseCfgText(source) {
  const txt = source.replace(/#.*$/gm, '');
  const block = n => new RegExp(`${n}\\s*\\{([\\s\\S]*?)\\n\\s*\\}`).exec(txt)[1];
  const attrs = s => { const o = {}; for (const m of s.matchAll(/(\w+)\s*=\s*("[^"]*"|[^,;\s]+)/g)) o[m[1]] = m[2].replace(/"/g, ''); return o; };
  const num = v => (v === undefined ? undefined : v.startsWith('$') ? parseInt(v.slice(1), 16) : parseInt(v, 10));
  const memory = [], segments = [];
  for (const l of block('MEMORY').split(';')) {
    const m = /^\s*(\w+)\s*:(.*)$/s.exec(l); if (!m) continue; const a = attrs(m[2]);
    memory.push({ name: m[1], start: num(a.start), size: num(a.size), file: a.file, fill: a.fill === 'yes', virtual: a.virtual === 'yes' });
  }
  for (const l of block('SEGMENTS').split(';')) {
    const m = /^\s*(\w+)\s*:(.*)$/s.exec(l); if (!m) continue; const a = attrs(m[2]);
    segments.push({ name: m[1], load: a.load, run: a.run, type: a.type, align: num(a.align), optional: a.optional === 'yes' });
  }
  return { memory, segments };
}

export const parseCfg = path => parseCfgText(readFileSync(path, 'latin1'));
