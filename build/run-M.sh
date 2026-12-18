cd /d/retro/lest-c64-rcp
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=$B NEW=build/rig-hfM.json node tools/cycles.mjs > build/cycles-hfM.txt 2>&1
BASE=$B NEW=build/rig-hfM.json node tools/shimmer.mjs --jobs 2 > build/shimmer-hfM.txt 2>&1
