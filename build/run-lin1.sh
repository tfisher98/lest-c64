#!/bin/bash
cd /d/retro/lest-c64-pc
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=build/rig-vp11.json NEW=build/rig-lin1.json node tools/cycles.mjs > build/cycles-lin1-vs-vp11.txt 2>&1
BASE=$B NEW=build/rig-lin1.json node tools/cycles.mjs > build/cycles-lin1-vs-main.txt 2>&1
BASE=build/rig-vp11.json NEW=build/rig-lin1.json node tools/shimmer.mjs --jobs 3 > build/shimmer-lin1-vs-vp11.txt 2>&1
BASE=$B NEW=build/rig-lin1.json node tools/shimmer.mjs --jobs 3 > build/shimmer-lin1-vs-main.txt 2>&1
echo done > build/run-lin1.done
