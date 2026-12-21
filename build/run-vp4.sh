#!/bin/bash
cd /d/retro/lest-c64-pc
B=D:/retro/lest-c64-hbase/build/rig-hbase.json
bash build/eqchk.sh > build/eqchk3.out 2>&1
BASE=build/rig-vp3.json NEW=build/rig-vp4.json node tools/cycles.mjs > build/cycles-vp4-vs-vp3.txt 2>&1
BASE=$B NEW=build/rig-vp4.json node tools/cycles.mjs > build/cycles-vp4-vs-main.txt 2>&1
echo done > build/run-vp4.done
