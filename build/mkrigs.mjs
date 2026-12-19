import { buildRig } from '../tools/rig.mjs';
const [what, root, d64, ...flags] = process.argv.slice(2);
const fl = Object.fromEntries(flags.map(f => f.split('=')));
console.log(what, buildRig({ MUSIC: '0', ...fl }, root, d64));
