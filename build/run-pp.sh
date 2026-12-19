#!/bin/bash
cd /d/retro/lest-c64-pc
BASE=build/rig-pc4.json NEW=build/rig-vp1.json node tools/shimmer-pp.mjs --jobs 3 > build/shimmer-pp-vp1-vs-pc4.txt 2>&1
echo done > build/run-pp.done
