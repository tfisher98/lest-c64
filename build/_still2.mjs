// two boundaries share one slot, still view: each frame A then B read/update the same adj
const step = (f, a) => { const K = Math.floor((f + a + 4) / 8); return [K, Math.floor(3 * (8 * K - f) / 4)]; };
let worst = 0, ex = null, settleWorst = 0;
for (let f1 = 0; f1 < 8; f1++) for (let f2 = 0; f2 < 8; f2++) for (let a0 = -9; a0 <= 9; a0++) {
  let a = a0, hist = [], seen = new Map();
  for (let fr = 0; fr < 40; fr++) { let K1, K2; [K1, a] = step(f1, a); [K2, a] = step(f2, a); hist.push(K1 + ',' + K2); }
  // frames from 10 on: how many distinct frames, and frame-to-frame changes
  const tail = hist.slice(10), ch = tail.filter((h, i) => i && h !== tail[i - 1]).length;
  if (ch > worst) { worst = ch; ex = [f1, f2, a0, tail.slice(0, 8)]; }
  let last = 0; hist.forEach((h, i) => { if (i && h !== hist[i - 1]) last = i; }); settleWorst = Math.max(settleWorst, last);
}
console.log('worst changes in frames 10..39 for a shared slot:', worst, JSON.stringify(ex), '| last frame at which any change occurs:', settleWorst);
