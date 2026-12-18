cd /d/retro/lest-c64-rcp
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=$B NEW=build/rig-hfF.json node tools/shimmer.mjs > build/shimmer-hfF.txt 2>&1
BASE=$B NEW=build/rig-hfF.json node tools/cycles.mjs > build/cycles-hfF.txt 2>&1
