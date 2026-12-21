#!/bin/bash
cd /d/retro/lest-c64-pc
i=0
while IFS= read -r S; do
  i=$((i+1))
  RIG=build/rig-vp3.json node tools/colseq.mjs "$S" 60 build/eq-a$i.json >/dev/null 2>&1
  RIG=build/rig-vp4.json node tools/colseq.mjs "$S" 60 build/eq-b$i.json >/dev/null 2>&1
  node -e '
const a=JSON.parse(require("fs").readFileSync("build/eq-a'$i'.json")),b=JSON.parse(require("fs").readFileSync("build/eq-b'$i'.json"));
let bad=0,n=0;for(let k=0;k<Math.min(a.length,b.length);k++){n++;if(JSON.stringify([a[k].h,a[k].f])!==JSON.stringify([b[k].h,b[k].f]))bad++;}
console.log("set '$i': frames",a.length,b.length,"differing",bad);'
done <<'SETS'
level=6 mode=walkf move=left step=2 bench=100 px=0b30 py=0760 pa=ff angfreeze=1
level=7 mode=walkf step=3 bench=80 px=0170 py=0530 pa=c1 angfreeze=1
level=9 mode=walkf move=right step=2 bench=100 px=0d80 py=09d0 pa=c3 angfreeze=1 svfreeze=1 noshock=1
level=10 mode=walkf step=3 bench=80 px=0570 py=05c0 pa=41 angfreeze=1
level=3 mode=walkf step=3 bench=80 px=0c90 py=08b0 pa=82 angfreeze=1
SETS
echo done > build/eqchk.done
