import fs from 'fs';
const [f, from, to, out] = process.argv.slice(2);
const L = fs.readFileSync(f, 'utf8').split(/\r?\n/);
const a = L.findIndex(l => l.startsWith(from)), b = L.findIndex((l, i) => i > a && l.includes(to));
const code = L.slice(a, b + 1).map(l => l.replace(/;.*/, '').replace(/\s+$/, '')).filter(l => l.trim());
fs.writeFileSync(out, code.join('\n') + '\n');
console.log(f, 'lines', a + 1, '-', b + 1, '->', code.length, 'instructions/labels');
