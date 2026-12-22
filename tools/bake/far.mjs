// The wide surroundings: 48 km of coast, fjords and alps, shaped by simulated rivers and then drowned by the sea.
import { Grid } from './grid.mjs'; import { Noise, clamp, lerp, sstep, smin, smax } from './noise.mjs';
import { fluvial } from './fluvial.mjs'; import { SIZE, FAR_N, FJORD, VALLEY } from './layout.mjs';
export function polyInfo(pts, step = 60) { // resample a control polyline with Catmull-Rom, keeping extra channels
  const out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(i - 1, 0)], b = pts[i], c = pts[i + 1], d = pts[Math.min(i + 2, pts.length - 1)]; const L = Math.hypot(c[0] - b[0], c[1] - b[1]), m = Math.max(1, Math.ceil(L / step));
    for (let q = 0; q < m; q++) { const t = q / m; out.push(b.map((_, k) => { const p0 = a[k], p1 = b[k], p2 = c[k], p3 = d[k]; if (k > 1) return p1 + (p2 - p1) * t; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); })); } }
  out.push(pts[pts.length - 1].slice()); return out;
}
// nearest point on a resampled polyline: {d, i, side, rest channels interpolated}
export function nearest(P, x, z, from = 0, to = P.length - 1) {
  let bd = 1e18, bi = 0, bt = 0; for (let i = from; i < to; i++) { const ax = P[i][0], az = P[i][1], bx = P[i + 1][0] - ax, bz = P[i + 1][1] - az; const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1); const dx = ax + bx * t - x, dz = az + bz * t - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; bt = t; } }
  const a = P[bi], b = P[bi + 1], side = Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]));
  return { d: Math.sqrt(bd), s: bi + bt, side, c: a.map((v, k) => v + (b[k] - v) * bt) };
}
export function buildFar(seed = 7, log = console.log) {
  const nz = new Noise(seed), nz2 = new Noise(seed + 11);
  const g = Grid.centred(FAR_N, 0, 0, SIZE), n = g.n, N = n * n, base = new Uint8Array(N), up = new Float32Array(N), K = new Float32Array(N), tal = new Float32Array(N);
  const F = polyInfo(FJORD, 120), V = polyInfo(VALLEY, 120);
  g.fill((x, z, i, j) => {
    const k = j * n + i, w = nz.fbm2(x / 5200, z / 5200, 3), coast = -15500 + 5200 * nz.fbm2(z / 9000, 3.3, 3) + 2400 * w;
    const inland = sstep(coast - 3500, coast + 6500, x);
    up[k] = (0.10 + 0.9 * inland) * (0.72 + 0.55 * nz2.fbm2(x / 8200 + 4, z / 8200, 3)) * (x < coast - 3500 ? 0.12 : 1);
    K[k] = 1 + 0.45 * nz2.fbm2(x / 2600, z / 2600, 3); tal[k] = 0.92 + 0.35 * nz.fbm2(x / 3100 - 7, z / 3100, 3);
    const f = nearest(F, x, z); let h = 60 + 260 * inland + 90 * nz.fbm2(x / 1700, z / 1700, 5) + Math.min(f.d * 0.02, 200);
    if (f.d < f.c[2] * 0.72) { base[k] = 1; h = f.c[3]; }
    if (i === 0 || (x < coast - 6500 && nz.fbm2(x / 2300, z / 2300, 4) < 0.16)) { base[k] = 1; h = -260; }
    return h;
  });
  // the main valley is a river too: seed it as a path of low ground so the network adopts it
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = g.X(i), z = g.Z(j), v = nearest(V, x, z); if (v.d < 320) g.d[j * n + i] = Math.min(g.d[j * n + i], v.c[3] + v.d * 0.06); }
  const t0 = Date.now();
  const { area, rec } = fluvial(g, { steps: 120, dt: 30, K: K.map((v) => v * 0.0048), m: 0.5, uplift: up, base, talus: tal, floodEvery: 5, minArea: 60000 });
  glaciate(g, area, base);
  log(`  far rivers ${(Date.now() - t0) / 1000}s`);
  return { grid: g, base, F, V };
}

// Ice widened the big river valleys into troughs: stamp a U profile along every large channel.
export function glaciate(g, area, base) {
  const { n, d: h, cell } = g, src = h.slice();
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, A = area[k] / 1e6; if (A < 3.5 || base[k]) continue;
    const R = Math.min(170 + 95 * Math.pow(A, 0.42), 1050), r = Math.ceil(R / cell);
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= n || y >= n) continue; const q = Math.hypot(a, b) * cell / R; if (q >= 1) continue; const o = y * n + x, t = src[k] + 8 + 620 * Math.pow(q, 3.2); if (h[o] > t) h[o] = t; }
  }
  // rest-angle relaxation, a few sweeps
  for (let it = 0; it < 24; it++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; for (const o of [k + 1, k + n]) { const df = h[k] - h[o], lim = 1.25 * cell; if (df > lim) { const m = (df - lim) * 0.25; h[k] -= m; h[o] += m; } else if (df < -lim) { const m = (-df - lim) * 0.25; h[k] += m; h[o] -= m; } } }
}
