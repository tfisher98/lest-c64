cd /d/retro/lest-c64-rcp
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
for X in hfG hfH; do
  BASE=$B NEW=build/rig-$X.json node tools/shimmer.mjs --jobs 2 > build/shimmer-$X.txt 2>&1
  BASE=$B NEW=build/rig-$X.json node tools/cycles.mjs > build/cycles-$X.txt 2>&1
done
