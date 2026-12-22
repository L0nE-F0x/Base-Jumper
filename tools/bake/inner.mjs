// The hero area: one valley, one wall, three lines. Designed by hand as curves and profiles, then weathered.
import { Grid } from './grid.mjs'; import { Noise, clamp, lerp, sstep, smin, smax } from './noise.mjs';
import { polyInfo, nearest } from './far.mjs'; import { EXIT, FJORD, VALLEY } from './layout.mjs'; import { parallelRows, share } from './par.mjs'; import { slump } from './droplets.mjs';

// crest of the ridge line: [x, z, y]
export const RIDGE = [[905, 520, 1290], [850, 330, 1130], [800, 190, 985], [735, 40, 898], [655, -120, 815], [560, -285, 728], [470, -450, 642], [385, -620, 552], [300, -780, 468], [215, -930, 385], [140, -1065, 318], [88, -1160, 276]];
// top edge of the great wall, north to south: [x, z, y]. The mountain is on its left (east) side.
export const HEAD = [[1330, 150, 1190], [1130, 235, 1235], [985, 330, 1262], [902, 460, 1294], [852, 590, 1314], [826, 700, 1322], [800, 810, 1316], [752, 930, 1302], [724, 1080, 1286], [735, 1240, 1262], [702, 1420, 1236], [640, 1620, 1190], [560, 1830, 1120], [420, 2050, 1010], [240, 2320, 900]];
// floor of the gorge: [x, z, y, halfWidth]
export const GORGE = [[535, 835, 1012, 44], [466, 940, 942, 30], [385, 1055, 872, 23], [312, 1190, 790, 20], [225, 1318, 704, 22], [95, 1405, 624, 19], [-45, 1480, 542, 21], [-150, 1590, 460, 18], [-235, 1722, 378, 19], [-330, 1838, 300, 22], [-392, 1895, 262, 25]];
// top of the shoulder that walls the gorge in on the valley side: [x, z, y]
export const SHOULDER = [[470, 800, 1010], [395, 905, 1000], [292, 1000, 965], [205, 1110, 905], [118, 1215, 830], [-10, 1300, 745], [-140, 1385, 660], [-250, 1500, 575], [-335, 1630, 480], [-420, 1745, 385]];
export const SIDEVALLEY = [[1950, 420, 120, 980], [1640, 160, 130, 800], [1360, -130, 150, 610], [1180, -470, 160, 420], [1060, -860, 170, 235], [980, -1260, 200, 95], [940, -1620, 260, 12], [930, -1950, 300, -60]];
export const RIVER = [[-1010, 3050, 86], [-900, 2650, 74], [-1100, 2280, 62.5], [-830, 1960, 55], [-1000, 1640, 47.5], [-740, 1390, 40], [-740, 1080, 33.5], [-400, 900, 28.5], [-470, 560, 23.5], [-90, 380, 19], [-120, 60, 15], [-440, -110, 12], [-400, -430, 8.8], [-60, -640, 6.2], [-130, -950, 3.9], [-470, -1100, 2.3], [-480, -1380, 0.9], [-330, -1590, 0.15], [-300, -1740, 0]];

const profile = (pts) => (x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 0; i < pts.length - 1; i++) if (x < pts[i + 1][0]) { const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; } const a = pts[pts.length - 2], b = pts[pts.length - 1]; return b[1] + ((b[1] - a[1]) / (b[0] - a[0])) * (x - b[0]); };
const eastWall = profile([[-60, 0], [0, 5], [90, 40], [230, 142], [320, 275], [400, 440], [478, 505], [520, 735], [566, 1010], [622, 1165], [720, 1275], [900, 1340], [1300, 1480]]);
const westWall = profile([[-60, 0], [0, 6], [110, 50], [240, 140], [330, 300], [392, 520], [480, 585], [530, 800], [600, 905], [760, 985], [1050, 1110], [1600, 1420]]);
const fjordWall = profile([[-400, -180], [-60, -60], [0, 6], [60, 60], [170, 190], [270, 420], [360, 560], [440, 860], [560, 1010], [900, 1200], [1500, 1420]]);
const headDrop = profile([[0, 0], [3, 24], [14, 140], [32, 296], [58, 402], [84, 446], [120, 560], [190, 690], [300, 838], [450, 1005], [620, 1160], [900, 1330]]);
const nose = profile([[0, 0], [0.5, 2.2], [1.6, 13], [3.2, 40], [6, 88], [12, 190], [28, 380], [52, 480], [96, 600], [190, 780], [330, 960], [900, 1340]]); // solid rock under the exit
const prow = profile([[0, 0], [0.5, 2.0], [1.6, 11], [3.4, 40], [12, 186], [28, 372], [52, 470], [96, 585], [190, 760], [330, 950], [500, 1120], [700, 1255], [900, 1330]]);

export function makeMacro(far, { seed = 21, size = 8600 } = {}) {
  const nz = new Noise(seed), nb = new Noise(seed + 5), nc = new Noise(seed + 9);
  const V = polyInfo(VALLEY, 40), F = polyInfo(FJORD, 60), S = polyInfo(SIDEVALLEY, 30), R = polyInfo(RIDGE, 14), G = polyInfo(GORGE, 10), SH = polyInfo(SHOULDER, 16), HD = polyInfo(HEAD, 18);
  // valley / fjord distances on a coarse lattice, then interpolated
  const cn = 360, lat = (P, ch) => { const a = Array.from({ length: ch + 2 }, () => Grid.centred(cn, 0, 150, size + 60)); for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) { const q = nearest(P, a[0].X(i), a[0].Z(j)); a[0].d[j * cn + i] = q.d; a[1].d[j * cn + i] = q.side; for (let c = 0; c < ch; c++) a[c + 2].d[j * cn + i] = q.c[c + 2]; } return a; };
  const v = lat(V, 2), f = lat(F, 2), s = lat(S, 2);
  const ex = EXIT, fw = ex.dir, rt = [-fw[1], fw[0]];
  const macro = (x, z) => {
    // break up every ruler-straight curve
    const wx = 46 * nz.fbm2(x / 420, z / 420, 4), wz = 46 * nz.fbm2(x / 420 + 31, z / 420 - 17, 4), X = x + wx, Z = z + wz;
    // vertical relief of the walls: buttresses, gullies, chimneys
    const but = nb.ridged2(X / 330, Z / 330, 4, 2.1, 0.55) - 0.45, chi = 0.45 * (nc.ridged2(x / 92, z / 92, 3, 2.1, 0.5) - 0.45), lf = nz.n2(x / 900 + 5, z / 900);
    // mountain mass: far landscape plus the hand-placed massifs
    let M = far.cubic(x + 160 * nz.n2(x / 700, z / 700), z + 160 * nz.n2(x / 700 + 9, z / 700 + 4));
    const bump = (cx, cz, h, rx, rz, p = 2.2) => h * Math.exp(-Math.pow(Math.hypot((X - cx) / rx, (Z - cz) / rz), p));
    const rid = nz.ridged2(X / 1150 + 3, Z / 1150, 6, 2.05, 0.52);
    let E = bump(1650, 1250, 1640, 1500, 1650, 3) + bump(1950, 1450, 260, 420, 420) + bump(1500, 2300, 180, 380, 330) + (rid - 0.5) * 330;
    let W = bump(-2950, 500, 1500, 1650, 2400, 3) + bump(-2550, 250, 250, 420, 380) + bump(-2750, 1450, 280, 380, 460) + bump(-2350, -1000, 190, 330, 330) + (rid - 0.5) * 380;
    const core = 1 - sstep(2300, 4100, Math.hypot(x + 100, (z - 200) * 0.92));
    M = lerp(M, Math.max(M, 760 + 420 * (rid - 0.3) + 120 * nz.n2(X / 520, Z / 520)), core);
    let N = bump(-700, -5200, 1480, 3600, 1500, 3) + bump(300, -4700, 190, 380, 330) + bump(-1900, -5000, 260, 460, 380) + (rid - 0.5) * 400;
    M = smax(smax(M, E, 160), smax(W, N, 160), 160);
    const rq = nearest(R, x, z), free = (1 - sstep(300, 560, rq.d + 60 * nz.n2(x / 260 + 2, z / 260))) * sstep(24, 52, rq.s);
    M = lerp(M, 40, free);
    // main valley trough
    const vd = v[0].bilinear(x, z), side = v[1].bilinear(x, z), hw = v[2].bilinear(x, z), fy = v[3].bilinear(x, z);
    const dv = vd - hw + (but * 95 + chi * 26) * sstep(20, 260, vd - hw) + 26 * nz.n2(x / 210, z / 210) * sstep(-30, 40, vd - hw);
    const tv = 1 + 0.2 * nz.n2(x / 640 + 13, z / 640) + 0.08 * nz.n2(x / 210, z / 210 + 9); const east = eastWall(dv * (1 + 0.10 * lf)) * lerp(tv, 1, 0.5), west = westWall(dv * (1 + 0.12 * lf)) * tv; const k = sstep(-0.6, 0.6, side);
    let trough = fy + lerp(east, west, k);
    let h = smin(M, trough, 46);
    // fjord trough
    const fd = f[0].bilinear(x, z), fh = f[2].bilinear(x, z), df = fd - fh + (but * 120 + chi * 24) * sstep(10, 260, fd - fh) + 40 * nz.n2(x / 260 + 7, z / 260);
    h = smin(h, fjordWall(df), 40);
    // side valley behind the ridge
    const sd = s[0].bilinear(x, z), sh = s[2].bilinear(x, z), sy = s[3].bilinear(x, z), ds = sd - sh + (but * 60 + chi * 18) * sstep(0, 160, sd - sh);
    h = smin(h, sy + (ds < 0 ? 0 : 0.55 * ds + 0.0042 * ds * ds), 40);
    // the great wall
    { const q = nearest(HD, x, z), on = sstep(0.5, 7, q.s) * (1 - sstep(HD.length - 14, HD.length - 1.5, q.s)); if (on > 0 && q.d < 1100) {
      const edge = q.c[2], out = q.side < 0 ? -q.d : q.d, rel = (but * 58 + chi * 20) * sstep(6, 120, Math.abs(out)) + 5 * nc.n2(x / 41, z / 41), d = out + rel;
      const plateau = edge + Math.max(0, -d) * 0.13 + 10 * nz.n2(x / 90, z / 90) * sstep(20, 120, -d) + 34 * nb.fbm2(x / 260, z / 260, 4) * sstep(60, 260, -d);
      const up = smax(plateau, Math.min(M, 1240 + Math.max(0, -d - 80) * 0.75), 60), apron = Math.min(h, 420 + 60 * nz.n2(x / 300, z / 300));
      const wall = d <= 0 ? up : smax(edge - headDrop(d), apron, 50); h = lerp(h, wall, on * (1 - sstep(820, 1080, q.d))); } }
    // the ridge
    { const q = rq; if (q.d < 700) { const jag = 9 * nc.ridged2(x / 46, z / 46, 3) - 5, w = sstep(0, 60, q.d); const d = Math.max(0, q.d + (but * 42 + chi * 20) * sstep(8, 90, q.d)); const fall = 1.95 * (Math.sqrt(d * d + 36) - 6) - 0.00105 * Math.min(d, 420) ** 2; const c = q.c[2] - 6 + jag * (1 - w * 0.4) - fall; const nose = q.s > R.length - 2.2 ? 0 : 1; h = smax(h, c, 26); if (nose === 0) h = Math.max(h, c); } }
    // the shoulder that walls in the gorge
    { const q = nearest(SH, x, z); if (q.d < 600) { const d = Math.max(0, q.d + (but * 50 + chi * 22) * sstep(8, 90, q.d)); const c = q.c[2] + 16 * nz.n2(x / 120, z / 120) + 10 * chi - 1.75 * (Math.sqrt(d * d + 900) - 30) + 0.0006 * Math.min(d, 300) ** 2; h = smax(h, c, 34); } }
    // the gorge: a slot between the great wall and the shoulder. Filled from below, cut from above.
    { const q = nearest(G, x, z); if (q.d < 320) { const wob = 10 * nc.fbm2(x / 44, z / 44, 3) + 7 * nz.n2(x / 95, z / 95), hwid = q.c[3] + wob * 0.4, d = q.d - hwid, stepUp = 26 + 9 * nz.n2(x / 60, z / 60 + 3), wall = d < 0 ? 4 * (q.d / hwid) ** 2 : 4 + (d * 3.9 < stepUp ? d * 3.9 : d * 3.9 < stepUp + 26 ? stepUp + (d * 3.9 - stepUp) * 0.22 : stepUp + 5.7 + (d * 3.9 - stepUp - 26) * 1.15), y = q.c[2] + wall;
      const open = sstep(0, 5, q.s) * (1 - 0.35 * sstep(G.length - 14, G.length - 1, q.s)); if (q.side < 0) { const bench = q.c[2] + 108 + 30 * nz.n2(x / 70, z / 70); h = lerp(h, Math.max(h, Math.min(y, bench)), (1 - sstep(150, 300, q.d)) * open); } else { const crest = q.c[2] + (82 + 26 * nz.n2(x / 85 + 7, z / 85) + 14 * chi) * open - 1.75 * Math.max(0, q.d - 62) ; h = lerp(h, Math.max(h, Math.min(y, crest)), (1 - sstep(170, 300, q.d)) * open); } if (q.s > 0.01 && q.s < G.length - 1.02) h = Math.min(h, y); } }
    { const e = G[G.length - 1], p = G[G.length - 4], L = Math.hypot(e[0] - p[0], e[1] - p[1]), ux = (e[0] - p[0]) / L, uz = (e[1] - p[1]) / L, a = (x - e[0]) * ux + (z - e[1]) * uz, b = Math.abs(-(x - e[0]) * uz + (z - e[1]) * ux); if (a > -2 && a < 330) { // over the edge, then a fan of stones that meets the valley floor
      const drop = a < 0 ? 0 : a < 5 ? a * 9 : a < 22 ? 45 + (a - 5) * 6.2 : 150 + (a - 22) * 0.5; const wide = Math.max(0, b - 26 - a * 0.5 + chi * 22 + 14 * nz.n2(x / 60, z / 60)); const bed = smax(e[2] - drop, fy + 2.5 + 2 * nz.n2(x / 70, z / 70 + 5), 22); const cut = Math.min(h, bed + wide * 2.3 - 9 * sstep(0, 30, wide) * sstep(0, 1, wide)); h = lerp(cut, h, sstep(150, 330, a + b * 0.25)); } }
    // the exit prow: a flat table with nothing under its nose
    { const dx = x - ex.x, dz = z - ex.z, r0 = Math.hypot(dx, dz); if (r0 < 420) { const a = dx * fw[0] + dz * fw[1], b = dx * rt[0] + dz * rt[1], jx = (1.9 * nc.n2(x / 9, z / 9) + 0.8 * nc.n2(x / 3.4, z / 3.4)) * lerp(0.12, 1, sstep(1.5, 9, Math.abs(b)));
      const oy0 = Math.abs(b) - 15 - Math.max(0, -a - 4) * 1.5, of = Math.hypot(Math.max(a - 14.2, 0), Math.max(oy0, 0)), oj = Math.hypot(Math.max(a - 14.2 - jx, 0), Math.max(oy0 - jx, 0)), od = lerp(oj, of, sstep(1, 7, of));
      const spread = Math.max(0, Math.abs(b) - 46 - Math.max(a, 0) * 0.42 + but * 34 + chi * 14), lim = ex.y - prow(Math.max(0, od + (but * 26 + chi * 12) * sstep(26, 110, od))) + spread * 3.2 + Math.max(0, -a - 30) * 6;
      const front = sstep(-26, -9, a), deep = Math.min(14.2 - a, -oy0); if (od > 0) { h = Math.max(h, ex.y + 0.1 - 400 * (1 - front) - nose(od) - 5 * sstep(4, 30, od) * nc.ridged2(x / 21, z / 21, 3)); h = smin(h, lim, Math.min(2.5, od * 0.8 + 0.01)); } // flat gneiss that has come off in sheets: low steps with sharp edges, rising inland
      const st = -(a + 0.45 * b) / 7.5 + 1.1 * nc.n2(x / 15, z / 15) + 0.25 * nc.n2(x / 4, z / 4), sheet = Math.floor(st) + sstep(0.88, 1, st - Math.floor(st)), rise = 0.2 * sstep(1.5, 6, Math.max(-a + 11, Math.abs(b) * 0.6));
      const top = ex.y + 0.05 * nc.n2(x / 5, z / 5) + clamp(sheet, -3, 12) * rise + Math.max(0, -a - 13) * 0.17 + 4 * sstep(20, 70, -a) * nc.n2(x / 19, z / 19);
      const on = lerp(sstep(0, 22, deep), od <= 0 ? 1 : 0, front) * sstep(-150, -40, a); if (on > 0) h = lerp(h, top, on); } }
    return h;
  };
  return { macro, polys: { V, F, S, R, G, SH }, valley: v, fjord: f };
}
const gridOf = (o) => new Grid(o.n, o.x0, o.z0, o.cell, new Float32Array(o.sab));
export const macroRows = (a) => { const { macro } = makeMacro(gridOf(a.far)); return (j, w, ch, out) => { const z = a.z0 + j * a.cell; for (let i = 0; i < w; i++) out[j * w + i] = macro(a.x0 + i * a.cell, z); }; };
export async function buildInner(far, { n = 2048, size = 8600 } = {}) {
  const g = Grid.centred(n, 0, 150, size); g.d = await parallelRows({ mod: import.meta.url, fn: 'macroRows', args: { far: share(far), x0: g.x0, z0: g.z0, cell: g.cell }, w: n, h: n }); return g;
}

// Landing places: [name, x, z, radius, height]. Flat, sunny and visible from the air.
export const LANDINGS = [
  { id: 'naustet', x: 118, z: -1478, r: 46, y: 2.6 }, { id: 'elvesletta', x: 128, z: -150, r: 52, y: 17.4 },
  { id: 'setra', x: -640, z: 2060, r: 44, y: 60.5 }, { id: 'holmen', x: -905, z: -2120, r: 24, y: 6.5 },
];
const RV = polyInfo(RIVER.map((p) => [p[0], p[1], p[2]]), 9);
export const riverHalf = (s, t, nz) => 19 + 7 * t + 7 * nz.n2(s / 9, 2.2) + 46 * sstep(0.93, 1, t);
// Everything that is shaped after the weathering, so rain cannot blur it.
export function finish(x, z, h, nz) {
  // islet
  { const dx = x + 905, dz = z + 2120, d = Math.hypot(dx * 0.82, dz) + 10 * nz.n2(x / 34, z / 34); if (d < 190) h = Math.max(h, 7.2 - Math.max(0, d - 26) * 0.42 - 0.0012 * Math.max(0, d - 26) ** 2 + 0.7 * nz.n2(x / 13, z / 13)); }
  // river: a bed below the water line and low banks above it
  { const q = nearest(RV, x, z); if (q.d < 170) { const t = q.s / RV.length, wl = q.c[2], w = riverHalf(q.s, t, nz), e = q.d - w; if (e < 0) h = Math.min(h, wl - 0.35 - 2.3 * Math.min(1, -e / 11)); else { const bank = wl + 0.22 + Math.min(e, 30) * 0.04 + 0.22 * nz.n2(x / 15, z / 15); h = lerp(h, lerp(bank, Math.max(h, wl + 0.7), sstep(5, 120, e)), sstep(-7, 0.6, h)); } } }
  for (const l of LANDINGS) { const d = Math.hypot(x - l.x, z - l.z); if (d < l.r * 2.4) h = lerp(l.y + 0.12 * nz.n2(x / 21, z / 21), h, sstep(l.r * 0.95, l.r * 2.3, d)); }
  return h;
}
// Loose ground slides to its angle of rest; hard rock stays put.
export function weather(g, { log = console.log } = {}) {
  const { n, d: h, cell } = g, loose = new Float32Array(n * n), t = Date.now();
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, s = Math.hypot(h[k + 1] - h[k - 1], h[k + n] - h[k - n]) / (2 * cell); loose[k] = 1 - sstep(0.8, 1.3, s); }
  slump(g, { iters: 14, rest: 0.74, where: loose }); log(`  scree ${(Date.now() - t) / 1000}s`);
}
// how much water has gathered above each spot (log scale, 0..1): dark streaks on rock, lush gullies on slopes
export function flow(g) {
  const { n, d: h } = g, N = n * n, key = new Uint32Array(N), lo = -500, hi = 2200, B = 1 << 18, count = new Uint32Array(B + 1); for (let k = 0; k < N; k++) { key[k] = clamp(((h[k] - lo) / (hi - lo)) * (B - 1), 0, B - 1); count[key[k] + 1]++; } for (let b = 0; b < B; b++) count[b + 1] += count[b]; const order = new Uint32Array(N); for (let k = 0; k < N; k++) order[count[key[k]]++] = k;
  const a = new Float32Array(N).fill(1), O = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1], L = [1, 1, 1, 1, 0.7071, 0.7071, 0.7071, 0.7071], w = new Float64Array(8);
  for (let q = N - 1; q >= 0; q--) { const k = order[q], x = k % n, y = (k / n) | 0; if (x < 1 || y < 1 || x > n - 2 || y > n - 2 || h[k] < 0) continue; let s = 0; for (let o = 0; o < 8; o++) { const d = (h[k] - h[k + O[o]]) * L[o]; w[o] = d > 0 ? d ** 2.2 : 0; s += w[o]; } if (s > 0) for (let o = 0; o < 8; o++) if (w[o] > 0) a[k + O[o]] += (a[k] * w[o]) / s; }
  for (let k = 0; k < N; k++) a[k] = clamp(Math.log2(a[k]) / 13, 0, 1); return a;
}
