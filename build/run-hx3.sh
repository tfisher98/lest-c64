#!/bin/bash
cd /d/retro/lest-c64-pc
while [ ! -f build/run-hx2.done ]; do sleep 30; done
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
BASE=build/rig-hx2.json NEW=build/rig-hx3.json node tools/cycles.mjs > build/cycles-hx3-vs-hx2.txt 2>&1
BASE=build/rig-hx2.json NEW=build/rig-hx3.json node tools/shimmer.mjs --jobs 3 > build/shimmer-hx3-vs-hx2.txt 2>&1
BASE=$B NEW=build/rig-hx3.json node tools/cycles.mjs > build/cycles-hx3-vs-main.txt 2>&1
echo done > build/run-hx3.done
