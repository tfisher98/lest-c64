cd /d/retro/lest-c64-rcp
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=$B NEW=build/rig-hfD.json node tools/shimmer.mjs > build/shimmer-hfD.txt 2>&1
BASE=$B NEW=build/rig-hfD.json node tools/cycles.mjs > build/cycles-hfD.txt 2>&1
