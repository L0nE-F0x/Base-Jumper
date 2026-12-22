// Queries against the landscape on the CPU: height, sunlight and the exact nearest point on the rock.
import { N, NEAR_N, NEAR_CELL, NEAR_X0, NEAR_Z0, FAR_N, FAR_CELL, FAR_0, LEAF } from './build.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const bil = (S, n, u, v) => { u = clamp(u, 0, n - 1.001); v = clamp(v, 0, n - 1.001); const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * n + i; return (S[k] * (1 - f) + S[k + 1] * f) * (1 - g) + (S[k + n] * (1 - f) + S[k + n + 1] * f) * g; };
export class Ground {
  constructor(w) { this.P = w.P; this.near = w.grids.near; this.far = w.grids.far; this.sun = w.sun; this.box = w.boxes; this.hit = { d: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, i: 0, j: 0 }; this.stack = new Int32Array(4096); this.skey = new Float32Array(4096); }
  isNear(x, z) { return x > NEAR_X0 + 9 && z > NEAR_Z0 + 9 && x < NEAR_X0 + (NEAR_N - 4) * NEAR_CELL && z < NEAR_Z0 + (NEAR_N - 4) * NEAR_CELL; }
  height(x, z) { return this.isNear(x, z) ? bil(this.near, NEAR_N, (x - NEAR_X0) / NEAR_CELL, (z - NEAR_Z0) / NEAR_CELL) : bil(this.far, FAR_N, (x - FAR_0) / FAR_CELL, (z - FAR_0) / FAR_CELL); }
  // the drawn surface under a spot, found by walking down on the real triangles
  floor(x, y, z) { for (let i = 0; i < 40; i++) { const h = this.closest(x, y, z, 30); if (!h || h.d < 0.012) break; y -= h.d; } return y; }
  normal(x, z, e = 3) { const a = this.height(x - e, z) - this.height(x + e, z), b = this.height(x, z - e) - this.height(x, z + e), L = Math.hypot(a, 2 * e, b); return [a / L, (2 * e) / L, b / L]; }
  sunlit(x, y, z) { const nr = this.isNear(x, z), S = nr ? this.sun.near : this.sun.far, f = (q) => (nr ? bil(S[q], NEAR_N, (x - NEAR_X0) / NEAR_CELL, (z - NEAR_Z0) / NEAR_CELL) : bil(S[q], FAR_N, (x - FAR_0) / FAR_CELL, (z - FAR_0) / FAR_CELL)), a = f(1), b = f(0); return clamp((y - a) / Math.max(b - a, 0.5), 0, 1); }
  // nearest point on the actual triangles within `max` metres; returns the shared hit record or null
  closest(x, y, z, max = 60) {
    const { P, box, stack, skey, hit } = this; let best = max * max, bi = -1, bj = -1, sp = 0; const top = box.length - 1;
    const dist = (l, i, j) => { const n = (N / LEAF) >> l, b = box[l], o = (j * n + i) * 6; const dx = x < b[o] ? b[o] - x : x > b[o + 3] ? x - b[o + 3] : 0, dy = y < b[o + 1] ? b[o + 1] - y : y > b[o + 4] ? y - b[o + 4] : 0, dz = z < b[o + 2] ? b[o + 2] - z : z > b[o + 5] ? z - b[o + 5] : 0; return dx * dx + dy * dy + dz * dz; };
    stack[0] = top << 24; skey[0] = 0; sp = 1; const cd = [0, 0, 0, 0], ck = [0, 0, 0, 0];
    while (sp) { const e = stack[--sp]; if (skey[sp] >= best) continue; const l = e >>> 24, j = (e >>> 12) & 4095, i = e & 4095;
      if (l === 0) { const j2 = Math.min(j * LEAF + LEAF, N - 1), i2 = Math.min(i * LEAF + LEAF, N - 1); for (let b = j * LEAF; b < j2; b++) for (let a = i * LEAF; a < i2; a++) { const o = (b * N + a) * 4, dx = P[o] - x, dy = P[o + 1] - y, dz = P[o + 2] - z, r = P[o + 3] * 3 + 2, d = dx * dx + dy * dy + dz * dz, lim = Math.sqrt(best) + r; if (d > lim * lim) continue; const t = this.quad(a, b, x, y, z, best); if (t < best) { best = t; bi = a; bj = b; } } continue; }
      let c = 0; for (let q = 0; q < 4; q++) { const a = i * 2 + (q & 1), b = j * 2 + (q >> 1), d = dist(l - 1, a, b); if (d < best) { let t = c++; while (t > 0 && cd[t - 1] < d) { cd[t] = cd[t - 1]; ck[t] = ck[t - 1]; t--; } cd[t] = d; ck[t] = ((l - 1) << 24) | (b << 12) | a; } }
      for (let q = 0; q < c; q++) { stack[sp] = ck[q]; skey[sp++] = cd[q]; } }
    if (bi < 0) return null; hit.d = Math.sqrt(best); hit.i = bi; hit.j = bj; return hit;
  }
  quad(i, j, x, y, z, best) { const P = this.P, a = (j * N + i) * 4, b = a + 4, c = a + N * 4, d = c + 4; let r = this.tri(a, b, d, x, y, z, best); if (r < best) best = r; r = this.tri(a, d, c, x, y, z, best); return r < best ? r : best; }
  tri(a, b, c, x, y, z, best) { // squared distance to a triangle; writes the hit when it improves on `best`
    const P = this.P, ax = P[a], ay = P[a + 1], az = P[a + 2], e0x = P[b] - ax, e0y = P[b + 1] - ay, e0z = P[b + 2] - az, e1x = P[c] - ax, e1y = P[c + 1] - ay, e1z = P[c + 2] - az, vx = ax - x, vy = ay - y, vz = az - z;
    const A = e0x * e0x + e0y * e0y + e0z * e0z, B = e0x * e1x + e0y * e1y + e0z * e1z, C = e1x * e1x + e1y * e1y + e1z * e1z, D = e0x * vx + e0y * vy + e0z * vz, E = e1x * vx + e1y * vy + e1z * vz, det = Math.max(A * C - B * B, 1e-9); let s = (B * E - C * D) / det, t = (B * D - A * E) / det;
    if (s < 0 || t < 0 || s + t > 1) { // closest edge
      const ea = clamp(-D / (A || 1), 0, 1), eb = clamp(-E / (C || 1), 0, 1), gx = e1x - e0x, gy = e1y - e0y, gz = e1z - e0z, ec = clamp(-((vx + e0x) * gx + (vy + e0y) * gy + (vz + e0z) * gz) / (gx * gx + gy * gy + gz * gz || 1), 0, 1); const q = (S, T) => { const dx = vx + e0x * S + e1x * T, dy = vy + e0y * S + e1y * T, dz = vz + e0z * S + e1z * T; return dx * dx + dy * dy + dz * dz; }; const q0 = q(ea, 0), q1 = q(0, eb), q2 = q(1 - ec, ec); if (q0 <= q1 && q0 <= q2) { s = ea; t = 0; } else if (q1 <= q2) { s = 0; t = eb; } else { s = 1 - ec; t = ec; } }
    const px = vx + e0x * s + e1x * t, py = vy + e0y * s + e1y * t, pz = vz + e0z * s + e1z * t, d = px * px + py * py + pz * pz; if (d >= best) return best; const h = this.hit; h.x = x + px; h.y = y + py; h.z = z + pz; let nx = e1y * e0z - e1z * e0y, ny = e1z * e0x - e1x * e0z, nz = e1x * e0y - e1y * e0x; const L = Math.hypot(nx, ny, nz) || 1; h.nx = nx / L; h.ny = ny / L; h.nz = nz / L; return d; }
}
