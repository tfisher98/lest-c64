cd /d/retro/lest-c64-rcp
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
for M in 40 64; do BASE=$B NEW=build/rig-hfN$M.json node tools/cycles.mjs > build/cycles-hfN$M.txt 2>&1; done
