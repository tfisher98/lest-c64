cd /d/retro/lest-c64-rcp
i=0
for W in "level=4 mode=walkf step=3 bench=60 angfreeze=1 px=0590 py=0760 pa=03" "level=7 mode=spinf bench=45 angfreeze=1 px=0ab0 py=0a50 pa=7f" "level=2 mode=walkf step=3 bench=90 angfreeze=1 px=04c0 py=0500 pa=7b" "level=10 mode=spinf bench=70 angfreeze=1 px=0570 py=05c0 pa=41"; do
  i=$((i+1))
  for R in M:build/rig-hfM.json; do
    tag=${R%%:*}; json=${R#*:}
    RIG=$json node tools/vprof.mjs "$W" --until benchEnd --top 3 --disass 0 --dump fe00-fe9f --out build/dump-$tag-$i > build/dump-$tag-$i.log 2>&1
  done
done
