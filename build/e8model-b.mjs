// e8model: the 3-bit (eighth pixel) height lookup of the E8 build. ONE source: patchE8.mjs inlines the part between the BEGIN/END markers into the
// builder (where hCos and NLOG already exist), and hxtest8.mjs / the sim import it.
//   Z = 16 * base + u9 + f[ix] + cosC[c]      all in 1/512 octave: k = Z >> 4 (32 steps an octave), q = Z & 15
//   u9 = the distance's own top 9 bits below its leading one (ix = the top 8 of them, b the 9th), f = log2(1+u) - u (a byte: <= 44)
//   S = (u9 & 15) + f + cosC <= 189, one byte;  k = oct[H] + (ix >> 3) + (S >> 4),  q = S & 15
//   V = E8[k] - round(dI[k] * q / 16) + 4  (eighths of a pixel, rounded): colH = V >> 3, colHF = V & 7, by the tables below
import * as M from './hmodel.mjs';
const hCos = M.hCos, NLOG = M.NLOG;
const HZSHIFT = i => i < 2 ? 3 : i < 4 ? 4 : i < 8 ? 5 : i < 16 ? 6 : 7;
//@@E8MODEL-BEGIN
const hfxBuild = (off = HFOFF) => {
  const S = 32, cosMax = Math.max(...hCos.map(v => Math.round(256 * Math.log2(1 / v))));
  const cos8 = hCos.map(v => Math.round(256 * Math.log2(1 / v)));
  const cosC = hCos.map(v => Math.max(0, Math.round((cosMax - 256 * Math.log2(1 / v)) / 256 * 512) + off));   // 1/512 octave, + the build's offset
  const fT = [...Array(256)].map((_, i) => Math.round(512 * (Math.log2(1 + (i + .5) / 256) - (i + .5) / 256)));
  const Cst = -1536;                                   // K >= 0 down to d = 64 (octave 6) at the smallest cos
  const oct = [...Array(25)].map((_, H) => H === 24 ? 32 : H < 1 ? 0 : 32 * (H < 2 ? 8 : H < 4 ? 9 : H < 8 ? 10 : H < 16 ? 11 : 12) - 192);   // [24]: the first cell's octave 7
  const ixb = [...Array(25)].map((_, H) => H < 2 || H === 24 ? 0 : H < 4 ? (H & 1) << 7 : H < 8 ? (H & 3) << 6 : H < 16 ? (H & 7) << 5 : (H & 15) << 4);
  const E8 = [...Array(260)].map((_, k) => Math.round(8 * Math.max(1, Math.min(254, 22528 * 2 ** (-(8 * k - cosMax - Cst) / 256)))));
  const dI = [...Array(256)].map((_, k) => Math.min(31, E8[k] - E8[k + 1]));
  const K16 = dI.map(d => d > 15).lastIndexOf(true) + 1;   // k below this has dI >= 16: the dq table's second page (k saturated at the top, dI 0, is far past 100 px)
  const BIAS = 36;                                     // 32 + 4: the rounding, and the 4 pixels eHi gives back
  const dq = [...Array(512)].map((_, i) => { const d = (i >> 8) * 16 + ((i >> 4) & 15), q = i & 15; return Math.max(0, BIAS - Math.round(d * q / 16)); });
  return { S, kI: [], fy: fT, fy2: fT.map((f, i) => f + 2 * (i & 7)), i3: fT.map((f, i) => i >> 3), s4: [...Array(190)].map((_, i) => i >> 4), eLoF: E8.slice(0, 256).map((v, k) => (v & 7) | (k < K16 ? 0x80 : 0)), fy2: fT.map((f, i) => f + 2 * (i & 7)), i3: fT.map((f, i) => i >> 3), s3: [...Array(48)].map((_, i) => i >> 3), eLoF: E8.slice(0, 256).map((v, k) => (v & 7) | (k < K16 ? 0x80 : 0)), cof8: cosC, cos8S: cos8.map(v => Math.round(v / 8)), oct, ixb, cosMax, Cst, K16,
    eHi: E8.slice(0, 256).map(v => Math.max(0, (v >> 3) - 4)), eLo: E8.slice(0, 256).map(v => v & 7), dI16: dI.map(d => (d & 15) << 4), dq };
};
// what castRay does, for a distance and a column: { px, a, k } = colH, colHF, and the k it parks
const hfxLook = (X, d, c) => {
  const H = d >> 8, Lo = d & 255; let ix, b = 0;
  if (H === 0) { if (Lo >= 128) ix = (Lo << 1) & 255; else ix = Lo >= 64 ? (Lo << 2) & 255 : 0; }
  else if (H === 1) ix = Lo;
  else { const sh = HZSHIFT(H) - 3; ix = (Lo >> sh) | X.ixb[H]; b = H < +(process.env.BLIM ?? 99) ? (Lo >> (sh - 1)) & 1 : 0; }
  const base = H === 0 ? (Lo >= 128 ? 32 : 0) : X.oct[H];
  const S = ((ix & 7) << 1 | b) + X.fy[ix] + X.cof8[c], k = base + (ix >> 3) + (S >> 4), q = S & 15;
  const A = X.eLo[k] + X.dq[(k < X.K16 ? 256 : 0) + X.dI16[k] + q]; return { k, px: X.eHi[k] + (A >> 3), a: A & 7 };
};
//@@E8MODEL-END
export { hfxBuild, hfxLook };
const HFOFF = +(process.env.HFOFF ?? 0);
