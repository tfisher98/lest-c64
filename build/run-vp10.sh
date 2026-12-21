#!/bin/bash
cd /d/retro/lest-c64-pc
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=build/rig-vp5.json NEW=build/rig-vp10.json node tools/cycles.mjs > build/cycles-vp10-vs-vp5.txt 2>&1
BASE=$B NEW=build/rig-vp10.json node tools/cycles.mjs > build/cycles-vp10-vs-main.txt 2>&1
BASE=$B NEW=build/rig-vp10.json node tools/shimmer.mjs --jobs 3 > build/shimmer-vp10-vs-main.txt 2>&1
echo done > build/run-vp10.done
