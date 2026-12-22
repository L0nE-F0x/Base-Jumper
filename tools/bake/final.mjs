// Samples the finished landscape on the adaptive grid and breaks the steep faces into blocks, slabs and ledges.
import { Grid } from './grid.mjs'; import { Noise, clamp, lerp, sstep } from './noise.mjs'; import { makeMacro, finish, RIDGE, GORGE } from './inner.mjs'; import { polyInfo, nearest } from './far.mjs'; import { EXIT } from './layout.mjs';
const RG = polyInfo(RIDGE.map((p) => p.slice(0, 2)), 14), GG = polyInfo(GORGE.map((p) => p.slice(0, 2)), 10);
const gridOf = (o) => new Grid(o.n, o.x0, o.z0, o.cell, new Float32Array(o.sab));
export function warpSampler(wn, WX, WZ) { // Catmull-Rom through the warp nodes, u,v in 0..1
  const c = (t) => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t], out = [0, 0];
  return (u, v) => { const a = clamp(u, 0, 1) * (wn - 1), b = clamp(v, 0, 1) * (wn - 1), i = Math.min(a | 0, wn - 2), j = Math.min(b | 0, wn - 2), f = c(a - i), g = c(b - j); let x = 0, z = 0; for (let q = 0; q < 4; q++) { const jj = clamp(j + q - 1, 0, wn - 1) * wn; for (let p = 0; p < 4; p++) { const k = jj + clamp(i + p - 1, 0, wn - 1), w = f[p] * g[q]; x += WX[k] * w; z += WZ[k] * w; } } out[0] = x; out[1] = z; return out; };
}
const S = [0, 0];
// Metres outwards from the face: slabs within slabs, split by cracks, stepped by tilted ledges.
export function rockOffset(nz, nw, x, y, z, sp) { // sp: metres between samples here; detail finer than that is left out
  const wx = 26 * nz.n3(x / 150, y / 170, z / 150) + 7 * nz.n3(x / 37, y / 41, z / 37), wy = 24 * nz.n3(x / 140 + 4, y / 140 + 7, z / 140) + 6 * nz.n3(x / 33, y / 33 + 2, z / 33), wz = 26 * nz.n3(x / 150 + 9, y / 170 - 4, z / 150 + 2) + 7 * nz.n3(x / 37 + 5, y / 41, z / 37 - 3);
  const X = x + wx, Y = y + wy, Z = z + wz, dip = Y + 0.34 * X - 0.22 * Z; let o = 0;
  nw.slabs3(X / 235, dip / 170, Z / 235, 1.5, S); o += S[0] * 15 - 5 * (1 - sstep(0, 0.05, S[1]));
  nw.slabs3(X / 88 + 7, (Y - 0.2 * X) / 105, Z / 88, 1.7, S); const k2 = 1 - sstep(24, 44, sp), k3 = 1 - sstep(8, 15, sp), k4 = 1 - sstep(3, 5.5, sp); o += k2 * S[0] * 6.4 - k2 * 4.2 * (1 - sstep(0, 0.07, S[1]));
  if (k3 > 0) { nw.slabs3(X / 33, dip / 29 + 3, Z / 33, 1.6, S); o += k3 * (S[0] * 2.9 - 1.5 * (1 - sstep(0, 0.09, S[1]))); }
  if (k4 > 0) { nw.slabs3(X / 12.5 + 3, dip / 10.5, Z / 12.5, 1.5, S); o += k4 * (S[0] * 1.15 - 0.5 * (1 - sstep(0, 0.12, S[1]))); }
  const led = sstep(-0.2, 0.35, nz.n3(x / 260, y / 230, z / 260 + 3)), t = (dip + 14 * nz.n3(x / 130, 0.3, z / 130)) / 61, s = t - Math.floor(t); o += led * 9 * (s * s * 0.6 + s * 0.4 - 0.45);
  return o;
}
export async function geoRows(a) {
  const far = gridOf(a.far), base = gridOf(a.macroGrid), soft = gridOf(a.softGrid), fin = gridOf(a.finGrid), WX = new Float32Array(a.wx), WZ = new Float32Array(a.wz), at = warpSampler(a.wn, WX, WZ), { macro } = makeMacro(far), nz = new Noise(77), nr = new Noise(303), nw = new Noise(404), nd = new Noise(505), nm = new Noise(21);
  const half = (fin.n - 1) * fin.cell / 2, cx = fin.x0 + half, cz = fin.z0 + half;
  return (j, w, ch, out) => { for (let i = 0; i < w; i++) {
    const q1 = at(Math.min(i + 1, w - 1) / (w - 1), j / (w - 1)).slice(), q2 = at(i / (w - 1), Math.min(j + 1, w - 1) / (w - 1)).slice(), [x, z] = at(i / (w - 1), j / (w - 1)), sp0 = Math.max(Math.hypot(q1[0] - x, q1[1] - z), Math.hypot(q2[0] - x, q2[1] - z)), edge = Math.max(Math.abs(x - cx), Math.abs(z - cz)), m = 1 - sstep(half - 900, half - 40, edge); let h = 0, d = 0;
    const farH = m < 1 ? far.cubic(x + 160 * nm.n2(x / 700, z / 700), z + 160 * nm.n2(x / 700 + 9, z / 700 + 4)) + 26 * nd.fbm2(x / 340, z / 340, 3) * sstep(20, 300, far.bilinear(x, z)) : 0;
    if (m > 0) {
      const e = 6, gx = (soft.bilinear(x + e, z) - soft.bilinear(x - e, z)) / (2 * e), gz = (soft.bilinear(x, z + e) - soft.bilinear(x, z - e)) / (2 * e), hx = Math.max(Math.abs(soft.bilinear(q1[0], q1[1]) - soft.bilinear(x, z)), Math.abs(soft.bilinear(q2[0], q2[1]) - soft.bilinear(x, z))), sp = Math.hypot(sp0, hx), sl = Math.hypot(gx, gz), core = Math.abs(x) < 1500 && z > -2500 && z < 3200;
      h = macro(x, z); if (sl < 1.4) h += (fin.bilinear(x, z) - base.bilinear(x, z)) * (1 - sstep(0.75, 1.3, sl));
      const ex = Math.hypot(x - EXIT.x, z - EXIT.z), calm = sstep(17, 60, ex), rock = sstep(0.45, 1.1, sl) * (ex < 160 ? sstep(3, 26, EXIT.y - h) : 1);
      if (h > 1) { const high = sstep(620, 900, h); h += calm * (rock * 2.2 * nd.fbm2(x / 31, z / 31, 3) + (1 - rock) * (sstep(0.1, 0.45, sl) * 1.1 * nd.fbm2(x / 19, z / 19, 3) + high * 5.5 * Math.max(0, nd.ridged2(x / 74, z / 74, 4) - 0.42))); }
      if (core) h = finish(x, z, h, nz);
      const st = sstep(0.8, 1.7, sl); if (st > 0 && h > -5) d = st * rockOffset(nr, nw, x, h, z, sp) * sstep(1.5, 14, Math.abs(h - EXIT.y) + sstep(24, 60, ex) * 20);
      if (d !== 0) { const a = nearest(RG, x, z).d, b = nearest(GG, x, z).d; if (d < 0) d = -Math.min(-d, 13, Math.max(0, a - 1.5) * 0.55, b < 90 ? Math.max(0, b - 12) * 0.4 : 13); else d = Math.min(d, 24, ex < 110 ? lerp(0.16 * Math.max(0, EXIT.y - h), 24, sstep(70, 110, ex)) : 24, b < 130 ? Math.max(0, b - 9) * 0.42 : 24); }
    }
    if (m < 1) h = lerp(farH, h, m); const k = (j * w + i) * 2; out[k] = h; out[k + 1] = d * m;
  } };
}
export async function skyRows(a) { // how much sky each place can see
  const far = gridOf(a.far), fin = gridOf(a.finGrid), WX = new Float32Array(a.wx), WZ = new Float32Array(a.wz), at = warpSampler(a.wn, WX, WZ), H = (x, z) => (fin.inside(x, z, 20) ? fin.bilinear(x, z) : far.bilinear(x, z)), D = 14, dist = [7, 14, 26, 45, 75, 125, 200, 320, 520, 850, 1400, 2300];
  return (j, w, ch, out) => { for (let i = 0; i < w; i++) { const [x, z] = at((i + 0.5) / w, (j + 0.5) / w), h = Math.max(H(x, z), 0) + 1.5; let s = 0; for (let q = 0; q < D; q++) { const an = ((q + 0.37 * ((i * 7 + j * 13) % 5) / 5) / D) * Math.PI * 2, c = Math.cos(an), n = Math.sin(an); let t = 0; for (const r of dist) { const v = (Math.max(H(x + c * r, z + n * r), 0) - h) / r; if (v > t) t = v; } s += 1 / (1 + t * t); } out[j * w + i] = s / D; } };
}
