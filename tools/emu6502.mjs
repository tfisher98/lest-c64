// emu6502.mjs -- a small NMOS 6502 (decimal mode off), plus the two undocumented opcodes this project uses: LAX zp ($a7) and SHY abs,X ($9c).
// For running a routine from a memory dump off the machine: const cpu = new CPU(mem); cpu.pc = ...; cpu.run(stopAt, maxSteps, trace?)
export class CPU {
  constructor(mem) { this.m = mem; this.a = this.x = this.y = 0; this.sp = 0xff; this.pc = 0; this.c = 0; this.z = 0; this.n = 0; this.v = 0; this.i = 1; this.d = 0; this.cycles = 0; }
  rd(a) { return this.m[a & 0xffff]; }
  wr(a, v) { this.m[a & 0xffff] = v & 255; }
  push(v) { this.wr(0x100 + this.sp, v); this.sp = (this.sp - 1) & 255; }
  pull() { this.sp = (this.sp + 1) & 255; return this.rd(0x100 + this.sp); }
  nz(v) { v &= 255; this.z = v === 0 ? 1 : 0; this.n = v >> 7; return v; }
  get p() { return this.c | this.z << 1 | this.i << 2 | this.d << 3 | 0x30 | this.v << 6 | this.n << 7; }
  set p(v) { this.c = v & 1; this.z = v >> 1 & 1; this.i = v >> 2 & 1; this.d = v >> 3 & 1; this.v = v >> 6 & 1; this.n = v >> 7 & 1; }
  w16(a) { return this.rd(a) | this.rd(a + 1) << 8; }
  // operand address by addressing mode; returns [addr, crossed]
  ea(mode) {
    const pc = this.pc;
    switch (mode) {
      case 'imm': this.pc++; return pc;
      case 'zp': this.pc++; return this.rd(pc);
      case 'zpx': this.pc++; return (this.rd(pc) + this.x) & 255;
      case 'zpy': this.pc++; return (this.rd(pc) + this.y) & 255;
      case 'abs': this.pc += 2; return this.w16(pc);
      case 'absx': { this.pc += 2; const b = this.w16(pc); return (b + this.x) & 0xffff; }
      case 'absy': { this.pc += 2; const b = this.w16(pc); return (b + this.y) & 0xffff; }
      case 'indx': { this.pc++; const z = (this.rd(pc) + this.x) & 255; return this.rd(z) | this.rd((z + 1) & 255) << 8; }
      case 'indy': { this.pc++; const z = this.rd(pc); return ((this.rd(z) | this.rd((z + 1) & 255) << 8) + this.y) & 0xffff; }
    }
    throw new Error('mode ' + mode);
  }
  adc(v) { const s = this.a + v + this.c; this.v = (~(this.a ^ v) & (this.a ^ s) & 0x80) ? 1 : 0; this.c = s > 255 ? 1 : 0; this.a = this.nz(s); }
  cmp(r, v) { const s = r - v; this.c = s >= 0 ? 1 : 0; this.nz(s); }
  br(cond) { const o = this.rd(this.pc++); if (cond) { this.pc = (this.pc + (o < 128 ? o : o - 256)) & 0xffff; } }
  step(trace) {
    const at = this.pc, op = this.rd(this.pc++);
    const cc = op & 3, bbb = op >> 2 & 7, aaa = op >> 5;
    const M1 = ['indx', 'zp', 'imm', 'abs', 'indy', 'zpx', 'absy', 'absx'];
    if (op === 0xa7) { const a = this.ea('zp'); this.a = this.x = this.nz(this.rd(a)); }                      // LAX zp
    else if (op === 0x9c) { const b = this.w16(this.pc); this.pc += 2; const t = (b + this.x) & 0xffff;        // SHY abs,X: stores Y & (H + 1)
      let addr = t; const v = this.y & ((b >> 8) + 1) & 255; if ((b & 0xff00) !== (t & 0xff00)) addr = (v << 8 | t & 255); this.wr(addr, v); }
    else if (cc === 1) {
      const mode = M1[bbb];
      if (aaa === 4) { this.wr(this.ea(mode), this.a); }                                                       // STA
      else { const v = this.rd(this.ea(mode));
        if (aaa === 0) this.a = this.nz(this.a | v); else if (aaa === 1) this.a = this.nz(this.a & v); else if (aaa === 2) this.a = this.nz(this.a ^ v);
        else if (aaa === 3) this.adc(v); else if (aaa === 5) this.a = this.nz(v); else if (aaa === 6) this.cmp(this.a, v); else this.adc(v ^ 255); }
    } else if (cc === 2) {
      if (op === 0x8a) this.a = this.nz(this.x); else if (op === 0x9a) this.sp = this.x; else if (op === 0xaa) this.x = this.nz(this.a); else if (op === 0xba) this.x = this.nz(this.sp);
      else if (op === 0xca) this.x = this.nz(this.x - 1); else if (op === 0xea) { }
      else {
        const M2 = ['imm', 'zp', 'acc', 'abs', null, aaa === 4 || aaa === 5 ? 'zpy' : 'zpx', null, aaa === 5 ? 'absy' : 'absx'], mode = M2[bbb];
        if (mode === 'acc') { const a = this.a; let r;
          if (aaa === 0) { this.c = a >> 7; r = a << 1; } else if (aaa === 1) { r = a << 1 | this.c; this.c = a >> 7; } else if (aaa === 2) { this.c = a & 1; r = a >> 1; } else { r = a >> 1 | this.c << 7; this.c = a & 1; }
          this.a = this.nz(r); }
        else if (aaa === 4) this.wr(this.ea(mode), this.x);
        else if (aaa === 5) this.x = this.nz(this.rd(this.ea(mode)));
        else { const ad = this.ea(mode), a = this.rd(ad); let r;
          if (aaa === 0) { this.c = a >> 7; r = a << 1; } else if (aaa === 1) { r = a << 1 | this.c; this.c = a >> 7; } else if (aaa === 2) { this.c = a & 1; r = a >> 1; } else if (aaa === 3) { r = a >> 1 | this.c << 7; this.c = a & 1; }
          else if (aaa === 6) r = a - 1; else r = a + 1;
          this.wr(ad, this.nz(r)); }
      }
    } else {   // cc 0 and the singles
      if (bbb === 4) { this.br([!this.n, !!this.n, !this.v, !!this.v, !this.c, !!this.c, !this.z, !!this.z][aaa]); }          // branches
      else if (op === 0x18) this.c = 0; else if (op === 0x38) this.c = 1; else if (op === 0x58) this.i = 0; else if (op === 0x78) this.i = 1; else if (op === 0xb8) this.v = 0;
      else if (op === 0xd8) this.d = 0; else if (op === 0xf8) this.d = 1;
      else if (op === 0xe8) this.x = this.nz(this.x + 1); else if (op === 0xc8) this.y = this.nz(this.y + 1); else if (op === 0x88) this.y = this.nz(this.y - 1);
      else if (op === 0xa8) this.y = this.nz(this.a); else if (op === 0x98) this.a = this.nz(this.y);
      else if (op === 0x48) this.push(this.a); else if (op === 0x68) this.a = this.nz(this.pull()); else if (op === 0x08) this.push(this.p); else if (op === 0x28) this.p = this.pull();
      else if (op === 0x4c) this.pc = this.w16(this.pc); else if (op === 0x6c) { const p = this.w16(this.pc); this.pc = this.rd(p) | this.rd((p & 0xff00) | ((p + 1) & 255)) << 8; }
      else if (op === 0x20) { const t = this.w16(this.pc); this.push((this.pc + 1) >> 8); this.push((this.pc + 1) & 255); this.pc = t; }
      else if (op === 0x60) { const l = this.pull(), h = this.pull(); this.pc = ((h << 8 | l) + 1) & 0xffff; }
      else if (op === 0x40) { this.p = this.pull(); const l = this.pull(), h = this.pull(); this.pc = h << 8 | l; }
      else {
        const M0 = ['imm', 'zp', null, 'abs', null, 'zpx', null, 'absx'], mode = M0[bbb];
        if (aaa === 1) { const v = this.rd(this.ea(mode)); this.z = (this.a & v) ? 0 : 1; this.n = v >> 7; this.v = v >> 6 & 1; }   // BIT
        else if (aaa === 4) this.wr(this.ea(mode), this.y); else if (aaa === 5) this.y = this.nz(this.rd(this.ea(mode)));
        else if (aaa === 6) this.cmp(this.y, this.rd(this.ea(mode))); else if (aaa === 7) this.cmp(this.x, this.rd(this.ea(mode)));
        else throw new Error('opcode $' + op.toString(16) + ' at $' + at.toString(16));
      }
    }
  }
  run(stops, max = 1e6, trace) { const S = new Set(stops); for (let n = 0; n < max; n++) { if (S.has(this.pc)) return n; if (trace) trace(this); this.step(); } throw new Error('no stop in ' + max + ' steps, pc $' + this.pc.toString(16)); }
}
