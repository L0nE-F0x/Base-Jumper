// Turns the compressed landscape into everything the game needs. Pure maths, runs in a worker.
import { decodeField } from '../codec.js';
export const N = 2048, NEAR_N = 2048, NEAR_CELL = 3, NEAR_X0 = -3072, NEAR_Z0 = -2972, FAR_N = 1024, FAR_CELL = 48000 / 1023, FAR_0 = -24000;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function decodeWorld(bytes) { const out = []; let o = 0; while (o < bytes.length) { const f = decodeField(bytes, o); o += f.size; out.push(f); } const [wx, wz, h, d, sky, wet] = out; return { wx, wz, h: h.data, d: d.data, sky, wet }; }

// x,z of every sample from the coarse net (Catmull-Rom, separable)
function upsample(src, n) {
  const mid = new Float32Array(n * N), out = new Float32Array(N * N), I = new Int32Array(N * 4), W = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { const a = (i / (N - 1)) * (n - 1), b = Math.min(a | 0, n - 2), t = a - b; for (let q = 0; q < 4; q++) I[i * 4 + q] = clamp(b + q - 1, 0, n - 1); W[i * 4] = ((-0.5 * t + 1) * t - 0.5) * t; W[i * 4 + 1] = (1.5 * t - 2.5) * t * t + 1; W[i * 4 + 2] = ((-1.5 * t + 2) * t + 0.5) * t; W[i * 4 + 3] = (0.5 * t - 0.5) * t * t; }
  for (let j = 0; j < n; j++) for (let i = 0; i < N; i++) { const q = i * 4, o = j * n; mid[j * N + i] = src[o + I[q]] * W[q] + src[o + I[q + 1]] * W[q + 1] + src[o + I[q + 2]] * W[q + 2] + src[o + I[q + 3]] * W[q + 3]; }
  for (let j = 0; j < N; j++) { const q = j * 4, a = I[q] * N, b = I[q + 1] * N, c = I[q + 2] * N, d = I[q + 3] * N, p = W[q], r = W[q + 1], s = W[q + 2], t = W[q + 3]; for (let i = 0; i < N; i++) out[j * N + i] = mid[a + i] * p + mid[b + i] * r + mid[c + i] * s + mid[d + i] * t; }
  return out;
}
export function surface(w) { // -> P: x, y, z, spacing
  const X = upsample(w.wx.data, w.wx.n), Z = upsample(w.wz.data, w.wz.n), H = w.h, D = w.d, P = new Float32Array(N * N * 4);
  // horizontal push direction for the rock relief: smoothed surface normal
  const M = N >> 1, nx = new Float32Array(M * M), nz = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = clamp(i * 2, 3, N - 4), b = clamp(j * 2, 3, N - 4), k = b * N + a, l = k - 3, r = k + 3, u = k - 3 * N, v = k + 3 * N; const ax = X[r] - X[l], ay = H[r] - H[l], az = Z[r] - Z[l], bx = X[v] - X[u], by = H[v] - H[u], bz = Z[v] - Z[u]; const cx = by * az - bz * ay, cy = bz * ax - bx * az, cz = bx * ay - by * ax, L = Math.hypot(cx, cy, cz) || 1; nx[j * M + i] = cx / L; nz[j * M + i] = cz / L; }
  for (const a of [nx, nz]) { const t = new Float32Array(M * M); for (let p = 0; p < 2; p++) { for (let j = 0; j < M; j++) for (let i = 1; i < M - 1; i++) { const k = j * M + i; t[k] = (a[k - 1] + 2 * a[k] + a[k + 1]) * 0.25; } for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { const k = j * M + i; a[k] = (t[k - M] + 2 * t[k] + t[k + M]) * 0.25; } } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, o = k * 4, d = D[k]; let px = X[k], pz = Z[k]; if (d !== 0) { const q = (j >> 1) * M + (i >> 1), a = nx[q], b = nz[q], L = Math.hypot(a, b); if (L > 0.05) { px += (a / L) * d; pz += (b / L) * d; } } P[o] = px; P[o + 1] = H[k]; P[o + 2] = pz; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = (j * N + (i < N - 2 ? i + 2 : i - 2)) * 4, b = ((j < N - 2 ? j + 2 : j - 2) * N + i) * 4, o = k * 4; const s = Math.hypot(P[a] - P[o], P[a + 1] - P[o + 1], P[a + 2] - P[o + 2]), t = Math.hypot(P[b] - P[o], P[b + 1] - P[o + 1], P[b + 2] - P[o + 2]); P[o + 3] = Math.max(s, t) * 0.5; }
  // spacing drives detail level, so it must vary gently: spread and smooth it
  const S = new Float32Array(256 * 256), B = N / 256; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let m = 0; for (let b = 0; b < B; b += 2) for (let a = 0; a < B; a += 2) m += P[((j * B + b) * N + i * B + a) * 4 + 3]; S[j * 256 + i] = m / 16; }
  for (let p = 0; p < 3; p++) { const t = S.slice(); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let m = 0, c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { m += t[clamp(j + b, 0, 255) * 256 + clamp(i + a, 0, 255)]; c++; } S[j * 256 + i] = m / c; } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = clamp((i + 0.5) / B - 0.5, 0, 254.999), v = clamp((j + 0.5) / B - 0.5, 0, 254.999), a = u | 0, b = v | 0, f = u - a, g = v - b, k = b * 256 + a; P[(j * N + i) * 4 + 3] = (S[k] * (1 - f) + S[k + 1] * f) * (1 - g) + (S[k + 256] * (1 - f) + S[k + 257] * f) * g; }
  return P;
}
export function normals(P, sky) { // RGBA8: normal, sky visibility
  const out = new Uint8Array(N * N * 4), sn = sky.n, sd = sky.data;
  for (let j = 0; j < N; j++) { const u = (j > 0 ? j - 1 : j) * N, v = (j < N - 1 ? j + 1 : j) * N, sj = clamp((j + 0.5) * sn / N - 0.5, 0, sn - 1.001), sb = sj | 0, sg = sj - sb; for (let i = 0; i < N; i++) {
    const l = (j * N + (i > 0 ? i - 1 : i)) * 4, r = (j * N + (i < N - 1 ? i + 1 : i)) * 4, a = (u + i) * 4, b = (v + i) * 4; const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[b] - P[a], by = P[b + 1] - P[a + 1], bz = P[b + 2] - P[a + 2]; const cx = by * az - bz * ay, cy = bz * ax - bx * az, cz = bx * ay - by * ax, L = 127 / (Math.sqrt(cx * cx + cy * cy + cz * cz) || 1), o = (j * N + i) * 4;
    out[o] = cx * L + 127.5; out[o + 1] = cy * L + 127.5; out[o + 2] = cz * L + 127.5; const si = clamp((i + 0.5) * sn / N - 0.5, 0, sn - 1.001), sa = si | 0, sf = si - sa, k = sb * sn + sa; out[o + 3] = clamp(((sd[k] * (1 - sf) + sd[k + 1] * sf) * (1 - sg) + (sd[k + sn] * (1 - sf) + sd[k + sn + 1] * sf) * sg) * 255, 0, 255);
  } }
  return out;
}
// plain top-down height grids for quick queries, water, shadows
function rasterise(P, n, x0, z0, cell, step) {
  const g = new Float32Array(n * n).fill(-1e4), inv = 1 / cell;
  for (let j = 0; j < N - 1; j += step) for (let i = 0; i < N - 1; i += step) {
    const a = (j * N + i) * 4, i2 = Math.min(i + step, N - 1), j2 = Math.min(j + step, N - 1), b = (j * N + i2) * 4, c = (j2 * N + i) * 4, d = (j2 * N + i2) * 4;
    const ax = (P[a] - x0) * inv, az = (P[a + 2] - z0) * inv, bx = (P[b] - x0) * inv, bz = (P[b + 2] - z0) * inv, cx = (P[c] - x0) * inv, cz = (P[c + 2] - z0) * inv, dx = (P[d] - x0) * inv, dz = (P[d + 2] - z0) * inv;
    const x1 = Math.max(0, Math.ceil(Math.min(ax, bx, cx, dx))), x2 = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx, dx))); if (x2 < x1) continue; const z1 = Math.max(0, Math.ceil(Math.min(az, bz, cz, dz))), z2 = Math.min(n - 1, Math.floor(Math.max(az, bz, cz, dz))); if (z2 < z1) continue;
    tri(g, n, x1, x2, z1, z2, ax, az, P[a + 1], bx, bz, P[b + 1], dx, dz, P[d + 1]); tri(g, n, x1, x2, z1, z2, ax, az, P[a + 1], dx, dz, P[d + 1], cx, cz, P[c + 1]);
  }
  // patch pinholes
  for (let p = 0; p < 6; p++) { let bad = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (g[k] > -9e3) continue; let s = 0, c = 0; for (const o of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, j > 0 ? k - n : -1, j < n - 1 ? k + n : -1]) if (o >= 0 && g[o] > -9e3) { s += g[o]; c++; } if (c) g[k] = s / c; else bad++; } if (!bad) break; }
  return g;
}
function tri(g, n, x1, x2, z1, z2, ax, az, ah, bx, bz, bh, cx, cz, ch) {
  const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) return; const id = 1 / den;
  for (let j = z1; j <= z2; j++) for (let i = x1; i <= x2; i++) { const u = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) * id, v = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) * id, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; const h = u * ah + v * bh + w * ch, k = j * n + i; if (h > g[k]) g[k] = h; }
}
export function heightGrids(P) { return { near: rasterise(P, NEAR_N, NEAR_X0, NEAR_Z0, NEAR_CELL, 1), far: rasterise(P, FAR_N, FAR_0, FAR_0, FAR_CELL, 1) }; }

// Sun: for every spot, the height above which the sun is visible (two values make a soft edge)
export function sunHeights(grids, sun, spread = 0.011) {
  const run = (H, n, x0, z0, cell, seed) => {
    const out = [new Float32Array(n * n), new Float32Array(n * n)], hl = Math.hypot(sun[0], sun[2]), sx = sun[0] / hl, sz = sun[2] / hl, el = Math.atan2(sun[1], hl), alongX = Math.abs(sx) > Math.abs(sz), dom = alongX ? sx : sz, oth = (alongX ? sz : sx) / Math.abs(dom), len = cell / Math.abs(dom), st = dom > 0 ? 1 : -1;
    for (let e = 0; e < 2; e++) { const S = out[e], drop = Math.tan(el + (e ? spread : -spread)) * len;
      for (let q = 0; q < n; q++) { const a = st > 0 ? n - 1 - q : q; for (let b = 0; b < n; b++) { const k = alongX ? b * n + a : a * n + b, ua = a + st, ub = b + oth; let s; if (ua < 0 || ua >= n || ub < 0 || ub > n - 1) s = seed ? seed[e](x0 + (alongX ? a : b) * cell, z0 + (alongX ? b : a) * cell) : -1e3; else { const i = Math.min(ub | 0, n - 2), f = ub - i, k0 = alongX ? i * n + ua : ua * n + i, k1 = alongX ? k0 + n : k0 + 1; const h0 = Math.max(H[k0], S[k0]), h1 = Math.max(H[k1], S[k1]); s = h0 * (1 - f) + h1 * f - drop; } S[k] = s; } } }
    return out; };
  const bil = (S, n, x0, z0, c) => (x, z) => { const u = clamp((x - x0) / c, 0, n - 1.001), v = clamp((z - z0) / c, 0, n - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * n + i; return (S[k] * (1 - f) + S[k + 1] * f) * (1 - g) + (S[k + n] * (1 - f) + S[k + n + 1] * f) * g; };
  const F = run(grids.far, FAR_N, FAR_0, FAR_0, FAR_CELL, null), Nr = run(grids.near, NEAR_N, NEAR_X0, NEAR_Z0, NEAR_CELL, F.map((S) => bil(S, FAR_N, FAR_0, FAR_0, FAR_CELL)));
  return { near: Nr, far: F };
}
// bounding boxes over the sample grid: detail selection and exact nearest-surface search share them
export const LEAF = 8;
export function boxes(P) {
  const lv = []; let n = N / LEAF, b = new Float32Array(n * n * 6);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a0 = 1e9, a1 = 1e9, a2 = 1e9, b0 = -1e9, b1 = -1e9, b2 = -1e9; const j2 = Math.min(j * LEAF + LEAF, N - 1), i2 = Math.min(i * LEAF + LEAF, N - 1); for (let y = j * LEAF; y <= j2; y++) for (let x = i * LEAF; x <= i2; x++) { const o = (y * N + x) * 4, p = P[o], q = P[o + 1], r = P[o + 2]; if (p < a0) a0 = p; if (p > b0) b0 = p; if (q < a1) a1 = q; if (q > b1) b1 = q; if (r < a2) a2 = r; if (r > b2) b2 = r; } const o = (j * n + i) * 6; b[o] = a0; b[o + 1] = a1; b[o + 2] = a2; b[o + 3] = b0; b[o + 4] = b1; b[o + 5] = b2; }
  lv.push(b); while (n > 1) { const m = n >> 1, c = new Float32Array(m * m * 6); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const o = (j * m + i) * 6; for (let q = 0; q < 6; q++) { const f = q < 3 ? Math.min : Math.max; c[o + q] = f(f(b[((j * 2) * n + i * 2) * 6 + q], b[((j * 2) * n + i * 2 + 1) * 6 + q]), f(b[((j * 2 + 1) * n + i * 2) * 6 + q], b[((j * 2 + 1) * n + i * 2 + 1) * 6 + q])); } } lv.push(c); b = c; n = m; }
  return lv;
}
