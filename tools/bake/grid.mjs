// A square height grid in world space plus the handful of operations the bake needs.
import { clamp } from './noise.mjs';
export class Grid {
  constructor(n, x0, z0, cell, data = null) { this.n = n; this.x0 = x0; this.z0 = z0; this.cell = cell; this.d = data || new Float32Array(n * n); }
  static centred(n, cx, cz, size) { const cell = size / (n - 1); return new Grid(n, cx - size / 2, cz - size / 2, cell); }
  clone() { return new Grid(this.n, this.x0, this.z0, this.cell, this.d.slice()); }
  X(i) { return this.x0 + i * this.cell; }
  Z(j) { return this.z0 + j * this.cell; }
  fill(fn) { const { n, d } = this; for (let j = 0; j < n; j++) { const z = this.Z(j); for (let i = 0; i < n; i++) d[j * n + i] = fn(this.X(i), z, i, j); } return this; }
  inside(x, z, m = 0) { const s = (this.n - 1) * this.cell; return x >= this.x0 + m && z >= this.z0 + m && x <= this.x0 + s - m && z <= this.z0 + s - m; }
  bilinear(x, z) {
    const n = this.n, u = clamp((x - this.x0) / this.cell, 0, n - 1.001), v = clamp((z - this.z0) / this.cell, 0, n - 1.001);
    const i = u | 0, j = v | 0, f = u - i, g = v - j, d = this.d, k = j * n + i;
    return (d[k] * (1 - f) + d[k + 1] * f) * (1 - g) + (d[k + n] * (1 - f) + d[k + n + 1] * f) * g;
  }
  // Catmull-Rom bicubic: used to upsample without visible facets
  cubic(x, z) {
    const n = this.n, u = clamp((x - this.x0) / this.cell, 0, n - 1.001), v = clamp((z - this.z0) / this.cell, 0, n - 1.001);
    const i = u | 0, j = v | 0, f = u - i, g = v - j, d = this.d;
    const w = (t) => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t];
    const a = w(f), b = w(g); let s = 0;
    for (let q = 0; q < 4; q++) { const jj = clamp(j + q - 1, 0, n - 1) * n; let r = 0; for (let p = 0; p < 4; p++) r += a[p] * d[jj + clamp(i + p - 1, 0, n - 1)]; s += r * b[q]; }
    return s;
  }
  blur(r, passes = 2) { // separable box blur, repeated: close to gaussian
    const n = this.n; let a = this.d, b = new Float32Array(n * n);
    for (let p = 0; p < passes; p++) {
      for (let j = 0; j < n; j++) { let s = 0; const o = j * n; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, n - 1)]; for (let i = 0; i < n; i++) { b[o + i] = s / (2 * r + 1); s += a[o + Math.min(i + r + 1, n - 1)] - a[o + Math.max(i - r, 0)]; } }
      for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += b[clamp(j, 0, n - 1) * n + i]; for (let j = 0; j < n; j++) { a[j * n + i] = s / (2 * r + 1); s += b[Math.min(j + r + 1, n - 1) * n + i] - b[Math.max(j - r, 0) * n + i]; } }
    }
    return this;
  }
}
