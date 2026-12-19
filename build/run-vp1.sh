#!/bin/bash
cd /d/retro/lest-c64-pc
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=$B NEW=build/rig-vp1.json node tools/cycles.mjs > build/cycles-vp1-vs-main.txt 2>&1
BASE=$B NEW=build/rig-vp1.json node tools/shimmer.mjs --jobs 2 > build/shimmer-vp1-vs-main.txt 2>&1
BASE=build/rig-pc4.json NEW=build/rig-vp1.json node tools/shimmer.mjs --jobs 2 > build/shimmer-vp1-vs-pc4.txt 2>&1
echo done > build/run-vp1.done
