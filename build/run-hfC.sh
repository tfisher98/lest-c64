cd /d/retro/lest-c64-rcp
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=$B NEW=build/rig-hfC.json node tools/shimmer.mjs > build/shimmer-hfC.txt 2>&1
BASE=$B NEW=build/rig-hfC.json node tools/cycles.mjs > build/cycles-hfC.txt 2>&1
