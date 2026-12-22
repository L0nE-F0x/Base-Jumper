// Adaptive grid. A square lattice is relaxed like a net of springs so that its cells have even size
// on the *surface* (cliffs get as many samples as meadows) and get finer near the flight lines.
import { clamp, sstep } from './noise.mjs'; import { polyInfo, nearest } from './far.mjs'; import { Grid } from './grid.mjs';
import { RIDGE, GORGE, HEAD, SHOULDER, RIVER, LANDINGS } from './inner.mjs'; import { EXIT, SIZE, FJORD } from './layout.mjs';
export function spacingField() { // wanted sample spacing in metres
  const feats = [ [polyInfo(RIDGE.map((p) => [p[0], p[1]]), 40), 1.7, 0.0062], [polyInfo(GORGE.map((p) => [p[0], p[1]]), 30), 1.5, 0.0066], [polyInfo(HEAD.slice(2, 11).map((p) => [p[0], p[1]]), 40), 1.9, 0.0066], [polyInfo(SHOULDER.map((p) => [p[0], p[1]]), 40), 2.0, 0.0066], [polyInfo(RIVER.slice(2).map((p) => [p[0], p[1]]), 60), 3.4, 0.0085], [[[EXIT.x + 40, EXIT.z + 20], [EXIT.x - 14, EXIT.z - 6]], 0.6, 0.012], ...LANDINGS.map((l) => [[[l.x - 10, l.z], [l.x + 10, l.z]], 2.2, 0.0085]), [[[-1250, 200], [-1150, 1500]], 4.2, 0.0085], [polyInfo(FJORD.slice(2, 9).map((p) => [p[0], p[1]]), 200), 16, 0.0105] ];
  const near = Grid.centred(700, 0, 150, 9000), far = Grid.centred(400, 0, 0, SIZE);
  const at = (x, z) => { let s = 1e9; for (const [P, a, g] of feats) { const d = nearest(P, x, z).d; s = Math.min(s, a + g * Math.max(0, d - 110)); } return s; };
  near.fill(at); far.fill(at); return (x, z) => (near.inside(x, z, 20) ? near.bilinear(x, z) : far.bilinear(x, z));
}
export function solveWarp(H, { W = 512, log = console.log } = {}) {
  const spacing = spacingField(), half = SIZE / 2; let n = 65, X = new Float64Array(n * n), Z = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const f = (t) => { const c = t * 2 - 1; return half * (0.16 * c + 0.84 * Math.sign(c) * Math.pow(Math.abs(c), 3.4)); }; X[j * n + i] = f(i / (n - 1)); Z[j * n + i] = f(j / (n - 1)); }
  while (true) {
    const kx = new Float64Array(n * n), kz = new Float64Array(n * n), h = new Float64Array(n * n), sweeps = n <= 65 ? 1200 : n <= 129 ? 1100 : n <= 257 ? 900 : 640, t0 = Date.now();
    const weights = (mix) => { for (let k = 0; k < n * n; k++) h[k] = H(X[k], Z[k]);
      const w = (a, b) => { const dx = X[b] - X[a], dz = Z[b] - Z[a], d = Math.max(Math.hypot(dx, dz), 0.05), l = Math.hypot(d, (h[b] - h[a]) * 1.0); return Math.min(l / d, 44) / spacing((X[a] + X[b]) / 2, (Z[a] + Z[b]) / 2); };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i < n - 1) { const v = w(k, k + 1); kx[k] = kx[k] ? kx[k] * (1 - mix) + v * mix : v; } if (j < n - 1) { const v = w(k, k + n); kz[k] = kz[k] ? kz[k] * (1 - mix) + v * mix : v; } } };
    for (let s = 0; s < sweeps; s++) {
      if (s % 12 === 0) weights(s < 12 ? 1 : 0.35);
      const om = s > sweeps - 40 ? 1.0 : 1.55;
      for (let j = 0; j < n; j++) for (let q = 0; q < n; q++) { const i = s & 1 ? n - 1 - q : q, k = j * n + i; const ex = i === 0 || i === n - 1, ez = j === 0 || j === n - 1; if (ex && ez) continue;
        let a = 0, bx = 0, bz = 0; if (i > 0) { const w = kx[k - 1]; a += w; bx += w * X[k - 1]; bz += w * Z[k - 1]; } if (i < n - 1) { const w = kx[k]; a += w; bx += w * X[k + 1]; bz += w * Z[k + 1]; } if (j > 0) { const w = kz[k - n]; a += w; bx += w * X[k - n]; bz += w * Z[k - n]; } if (j < n - 1) { const w = kz[k]; a += w; bx += w * X[k + n]; bz += w * Z[k + n]; }
        if (!ex) X[k] += (bx / a - X[k]) * om; if (!ez) Z[k] += (bz / a - Z[k]) * om; }
    }
    log(`  warp ${n - 1}: ${(Date.now() - t0) / 1000}s`); if (n - 1 >= W) break;
    const m = (n - 1) * 2 + 1, X2 = new Float64Array(m * m), Z2 = new Float64Array(m * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const u = i / 2, v = j / 2, a = Math.min(u | 0, n - 2), b = Math.min(v | 0, n - 2), f = u - a, g = v - b, k = b * n + a, bl = (A) => (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + n] * (1 - f) + A[k + n + 1] * f) * g; X2[j * m + i] = bl(X); Z2[j * m + i] = bl(Z); }
    X = X2; Z = Z2; n = m;
  }
  return { n, X, Z };
}
