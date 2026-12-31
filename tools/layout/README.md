# tools/layout -- a layout engine as a library

Constraints in (an ld65-style memory configuration, a zero-page pool), source lines in, rewritten source lines out. It began in tfisher98's C=128 port of vicdoom
(tfisher98/vicdoom, branch `c128-mjs`, which uses it through the `mjs/vendor/lest` submodule) and is kept here so that other JS-assembler builds can share it.
Nothing in it runs an assembler, reads a build directory or knows a memory model: the program's build script owns those. `node tools/layout/test.mjs` tests it on
synthetic modules (no emulator, no build).

## The module format the build script provides

```js
{ name, chunks: Map(segmentName -> [{ text, src }]), order: [segmentName, ...] }
```

A module is one source file split at its `!segment NAME` lines; each chunk is the file's lines for that segment, in order. The dialect is the one `asm6502.mjs` reads
(`label:`, `name = $xx`, `!byte`, `!word`, `!fill n, v`, `!res n`) plus `!segment`. The build script concatenates the chunks into the memory configuration's layout,
assembles once (or twice, with load/run segments), and compares the result with whatever test it trusts.

## What is here

| file | does |
|---|---|
| `cfg.mjs` | `parseCfg(path)` / `parseCfgText(text)`: the MEMORY and SEGMENTS blocks of an ld65 cfg, with `run =` (load/run segments) and `virtual = yes` (an area with no address: load images) |
| `classify.mjs` | `classifyVariables(vars, sources)`: per variable, how the code names it -- refs, instructions that would shrink in zero page (`zpsave`), indexed, `#<` / `#>` taken, offsets -- and a verdict FIXED / PAGE / ALIGN / MOVE |
| `zp-promote.mjs` | `promoteZeroPage(mods, rows, zp, opts)`: moves uninitialised (BSS) variables into a zero-page pool, ranked by instructions shortened per byte; returns the generated module (the equates, and a `zpinit` that clears them) and hooks the start-up routine that clears the BSS |
| `loadcopy.mjs` | `loadcopyModule(loadSegs, opts)`: the `copyimg` start-up routine for segments stored in one place and run from another (ld65's `load = X, run = Y`) |
| `place.mjs` | `planPlacement({ pieces, regions, slack })`: best-fit-decreasing placement of code pieces (a module's chunk, or one `.proc` of it) into regions under per-piece `allow` constraints; `applyPlacement(mods, assign)` moves the lines into the region segments; `procBlocks(lines)` finds the `name:	; .proc name` .. `; .endproc` blocks. The caller's knowledge is the constraint (vicdoom: code that never runs while the KERNAL ROM is mapped may live under it) |

## Using it (the order that matters)

1. Build once without the engine; write `vars` (name, address, size, segment) and classify: `rows = classifyVariables(vars, sources)`.
2. `promoteZeroPage(mods, rows, { pool }, opts)`; append `result.extra` to `mods`. The zero-page segment must come first in the link, so the assembler sees the equates before
   their uses and picks the short forms.
3. For load/run segments: `loadcopyModule(loadSegs)`, appended to `mods`; assemble once with `__SEG_LOAD__ = 0`, lay out the output files, read each load image's address,
   define `__SEG_LOAD__` / `__SEG_RUN__` / `__SEG_SIZE__` and assemble again. Call `copyimg` before anything uses the memory the images were decrunched into.
4. Test by behaviour, not by bytes: the layout changes the bytes on purpose.

## The pool is the caller's responsibility

The library takes a list of free zero-page bytes and trusts it. Compute it conservatively: tfisher98's C=128 build reserves everything its named variables use, every
literal zero-page operand, everything the KERNAL ROM was observed to write after boot (a tracepoint run in VICE: `trace store 0002 00ff`, filtered by PC in the ROM), and the whole
KERNAL area (`$90` up) whether or not it was seen written.
