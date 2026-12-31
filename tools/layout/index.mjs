// tools/layout -- a layout engine as a library: constraints in (an ld65-style memory configuration, a zero-page pool), source lines in, rewritten source lines out.
// The program's build script owns the module format (see README.md) and the assembler; nothing here runs an assembler or reads a build directory.
export { parseCfg, parseCfgText } from './cfg.mjs';
export { classifyVariables, summarizeVariables } from './classify.mjs';
export { promoteZeroPage, groupsOf } from './zp-promote.mjs';
export { loadcopyModule } from './loadcopy.mjs';
export { planPlacement, applyPlacement, procBlocks } from './place.mjs';
