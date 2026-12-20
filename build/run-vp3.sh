#!/bin/bash
cd /d/retro/lest-c64-pc
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=$B NEW=build/rig-vp3.json node tools/cycles.mjs > build/cycles-vp3-vs-main.txt 2>&1
BASE=build/rig-vp2.json NEW=build/rig-vp3.json node tools/shimmer-pp.mjs --jobs 3 > build/shimmer-pp-vp3-vs-vp2.txt 2>&1
BASE=$B NEW=build/rig-vp3.json node tools/shimmer.mjs --jobs 3 > build/shimmer-vp3-vs-main.txt 2>&1
echo done > build/run-vp3.done
