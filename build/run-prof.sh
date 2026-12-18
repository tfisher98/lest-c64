cd /d/retro/lest-c64-rcp
for W in "level=4 mode=walkf step=3 bench=300 angfreeze=1 px=0590 py=0760 pa=03" "level=7 mode=spinf bench=300 angfreeze=1 px=0ab0 py=0a50 pa=7f"; do
  n=$(echo "$W" | sed 's/.*mode=\([a-z]*\).*/\1/')
  for R in base:D:/retro/lest-c64-hbase/build/rig-hbase.json C:build/rig-hfJ.json L:build/rig-hfK.json; do
    tag=${R%%:*}; json=${R#*:}
    RIG=$json node tools/vprof.mjs "$W" --until benchEnd --top 40 --disass 6 --out build/prof-$tag-$n.txt > build/prof-$tag-$n.log 2>&1
  done
done
