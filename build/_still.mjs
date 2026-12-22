// view still: x8 = 8c+f fixed; state adj; col = c + floor((f+adj+4)/8); e = 8K - f; adj' = floor(3e/4)
let worstTrans = 0, cyc = new Map(), cols = new Map();
for (let f = 0; f < 8; f++) {
  let maxT = 0, maxCyc = 1, maxCols = 1;
  for (let a0 = -9; a0 <= 9; a0++) {
    let a = a0, seen = new Map(), seq = [], i = 0;
    while (!seen.has(a)) { seen.set(a, i++); const K = Math.floor((f + a + 4) / 8); seq.push(K); a = Math.floor(3 * (8 * K - f) / 4); }
    const start = seen.get(a), cycle = seq.slice(start);
    maxT = Math.max(maxT, start); maxCyc = Math.max(maxCyc, cycle.length);
    maxCols = Math.max(maxCols, new Set(seq).size);
    if (cycle.length > 1) console.log('f', f, 'a0', a0, 'CYCLE of', cycle.length, cycle);
  }
  console.log('f', f, 'frames before it settles (max)', maxT, 'longest cycle', maxCyc, 'distinct columns seen from any start', maxCols);
}
