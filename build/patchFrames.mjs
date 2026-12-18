// patchFrames: tools/frames.mjs says what the monitor replied when the reply is not the shape it parses (it crashed with a null exec, line 95)
import fs from 'fs';
const F = 'tools/frames.mjs';
let t = fs.readFileSync(F, 'utf8');
const crlf = t.includes('\r\n');
t = t.replace(/\r\n/g, '\n');
const r = (a, b) => { if (t.split(a).length !== 2) throw new Error('need exactly one: ' + a); t = t.replace(a, () => b); };
r('const mon = await textMonitor(PORT), cmd = mon.cmd;\n',
  'const mon = await textMonitor(PORT), cmd = mon.cmd;\n' +
  '// a monitor reply that is not the shape we parse (seen under load, 2026-12-18: exec returned null): say what it WAS, as the last line of stderr\n' +
  'const grab = (re, s, what) => { const r = re.exec(s); if (!r) { console.error(`monitor reply to "${what}" did not match ${re}: ${JSON.stringify(s)}`); process.exit(1); } return r; };\n');
r('parseInt(PR.exec(o)[1], 16) === GO', 'parseInt(grab(PR, o, "x")[1], 16) === GO');
r('const pc = parseInt(PR.exec(o)[1], 16);', 'const pc = parseInt(grab(PR, o, "x")[1], 16);');
r(String.raw`parseInt(/:[0-9a-f]{4}\s+([0-9a-f]{2})/i.exec(q)[1], 16) === 0`, String.raw`parseInt(grab(/:[0-9a-f]{4}\s+([0-9a-f]{2})/i, q, "m flipReq")[1], 16) === 0`);
r(String.raw`const hi = parseInt(/:[0-9a-f]{4}\s+([0-9a-f]{2})/i.exec(m)[1], 16);`, String.raw`const hi = parseInt(grab(/:[0-9a-f]{4}\s+([0-9a-f]{2})/i, m, "m BASEHI")[1], 16);`);
fs.writeFileSync(F, crlf ? t.replace(/\n/g, '\r\n') : t);
console.log('ok', crlf);
