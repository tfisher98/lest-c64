// loadcopy.mjs -- start-up code for LOAD/RUN segments (ld65's `load = X, run = Y`): a segment whose bytes are stored in one memory area of the main image but assembled
// and executed at another address. `copyimg` copies each from where the file's load put it to where it runs.
//
//   loadcopyModule(loadSegs, opts)  ->  module { name: 'loadcopy', chunks: Map(init -> lines) }
//     loadSegs  [{ name }]   the segments (cfg segments with run != load). The assembly must define, per segment, __NAME_LOAD__ (the address the packed program's
//                            decrunch leaves the image at), __NAME_RUN__ and __NAME_SIZE__ -- two passes: the first assembly gives the sizes, hence the file layout,
//                            hence the load addresses
//     opts      { init = 'INIT', ptr = ['ptr1', 'ptr2'], tmp = ['tmp1', 'tmp2'] }   the segment the code goes in, and two zero-page pointers and two scratch bytes
//               that are free until the program proper starts
//
// IT MUST RUN BEFORE ANYTHING USES THE MEMORY THE IMAGES SIT IN. The load images follow the main image in the file, so they land in whatever the program uses a moment later
// (its BSS, a table page): the BSS clear and any table generation must come after the copy. Call `copyimg` first thing from the start-up code.
export function loadcopyModule(loadSegs, opts = {}) {
  const initSeg = opts.init ?? 'INIT', [p1, p2] = opts.ptr ?? ['ptr1', 'ptr2'], [t1, t2] = opts.tmp ?? ['tmp1', 'tmp2'];
  const L = [], put = t => L.push({ text: t, src: 'loadcopy' });
  put('; loadcopy -- generated: copy the merged segments from their load images to their run addresses');
  put('copyimg:');
  put('\tldx #$00');
  put('copyimg_next:');
  put('\tlda copyimg_tab,x\t; source (the load image)');
  put(`\tsta ${p1}`);
  put('\tlda copyimg_tab+1,x');
  put(`\tsta ${p1}+1`);
  put('\tlda copyimg_tab+2,x\t; destination (the run address)');
  put(`\tsta ${p2}`);
  put('\tlda copyimg_tab+3,x');
  put(`\tsta ${p2}+1`);
  put('\tlda copyimg_tab+4,x\t; whole pages');
  put(`\tsta ${t1}`);
  put('\tlda copyimg_tab+5,x\t; and the bytes after them');
  put(`\tsta ${t2}`);
  put('\ttxa');
  put('\tpha');
  put(`\tldx ${t1}`);
  put('\tbeq copyimg_tail');
  put('copyimg_page:');
  put('\tldy #$00');
  put('copyimg_byte:');
  put(`\tlda (${p1}),y`);
  put(`\tsta (${p2}),y`);
  put('\tiny');
  put('\tbne copyimg_byte');
  put(`\tinc ${p1}+1`);
  put(`\tinc ${p2}+1`);
  put('\tdex');
  put('\tbne copyimg_page');
  put('copyimg_tail:');
  put('\tldy #$00');
  put('copyimg_rest:');
  put(`\tcpy ${t2}`);
  put('\tbeq copyimg_done');
  put(`\tlda (${p1}),y`);
  put(`\tsta (${p2}),y`);
  put('\tiny');
  put('\tbne copyimg_rest');
  put('copyimg_done:');
  put('\tpla');
  put('\tclc');
  put('\tadc #$06');
  put('\ttax');
  put(`\tcpx #${6 * loadSegs.length}`);
  put('\tbcc copyimg_next');
  put('\trts');
  put('copyimg_tab:\t\t; per segment: load address, run address, size in whole pages, bytes after them');
  for (const s of loadSegs) {
    put(`\t!word __${s.name}_LOAD__, __${s.name}_RUN__\t; ${s.name}`);
    put(`\t!byte >__${s.name}_SIZE__, <__${s.name}_SIZE__`);
  }
  return { name: 'loadcopy', path: '(generated)', chunks: new Map([[initSeg, L]]), order: [initSeg] };
}
