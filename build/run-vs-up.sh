cd /d/retro/lest-c64-rcp
node build/mkrigs.mjs up D:/retro/lest-c64-hup build/rig-hup.d64 > build/mkrig-up.txt 2>&1
BASE=D:/retro/lest-c64-hup/build/rig-hup.json NEW=build/rig-hfB.json node tools/shimmer.mjs > build/shimmer-hfB-vs-up.txt 2>&1
BASE=D:/retro/lest-c64-hup/build/rig-hup.json NEW=build/rig-hfB.json node tools/cycles.mjs > build/cycles-hfB-vs-up.txt 2>&1
