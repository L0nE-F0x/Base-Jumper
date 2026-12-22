// Rain. Each drop rolls downhill, picks up rock where it runs fast and drops it where it slows.
import { mulberry32 } from './noise.mjs';
export function droplets(grid, count, { seed = 3, inertia = 0.12, capacity = 5, minCap = 0.012, erode = 0.28, deposit = 0.28, evaporate = 0.018, gravity = 4, life = 56, radius = 2, mask = null, spawn = null } = {}) {
  const { n, cell, d: h } = grid, rnd = mulberry32(seed), wet = new Float32Array(n * n), sed = new Float32Array(n * n), inv = 1 / cell;
  const bo = [], bw = []; let ws = 0; for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) { const q = Math.hypot(x, y); if (q < radius + 0.001) { const w = 1 - q / (radius + 0.5); bo.push(y * n + x); bw.push(w); ws += w; } } for (let i = 0; i < bw.length; i++) bw[i] /= ws;
  const m = radius + 2;
  for (let c = 0; c < count; c++) {
    let x = m + rnd() * (n - 2 * m), y = m + rnd() * (n - 2 * m); if (spawn && rnd() > spawn[(y | 0) * n + (x | 0)]) continue;
    let dx = 0, dy = 0, v = 1, w = 1, s = 0;
    for (let l = 0; l < life; l++) {
      const i = x | 0, j = y | 0, k = j * n + i, f = x - i, g = y - j, a = h[k], b = h[k + 1], e = h[k + n], q = h[k + n + 1];
      const gx = ((b - a) * (1 - g) + (q - e) * g) * inv, gy = ((e - a) * (1 - f) + (q - b) * f) * inv, hh = (a * (1 - f) * (1 - g) + b * f * (1 - g) + e * (1 - f) * g + q * f * g) * inv;
      dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia); const L = Math.hypot(dx, dy); if (L < 1e-6) break; dx /= L; dy /= L;
      x += dx; y += dy; if (x < m || y < m || x >= n - m || y >= n - m) break;
      const i2 = x | 0, j2 = y | 0, k2 = j2 * n + i2, f2 = x - i2, g2 = y - j2, nh = (h[k2] * (1 - f2) * (1 - g2) + h[k2 + 1] * f2 * (1 - g2) + h[k2 + n] * (1 - f2) * g2 + h[k2 + n + 1] * f2 * g2) * inv, dh = nh - hh;
      if (nh < 0) break; wet[k] += w;
      const cap = Math.max(-dh * v * w * capacity, minCap);
      if (s > cap || dh > 0) { const am = (dh > 0 ? Math.min(dh, s) : (s - cap) * deposit); s -= am; const M = am * cell; h[k] += M * (1 - f) * (1 - g); h[k + 1] += M * f * (1 - g); h[k + n] += M * (1 - f) * g; h[k + n + 1] += M * f * g; sed[k] += M; }
      else { const am = Math.min((cap - s) * erode, -dh) * (mask ? mask[k] : 1); for (let z = 0; z < bo.length; z++) h[k + bo[z]] -= am * bw[z] * cell; s += am; sed[k] -= am * cell; }
      v = Math.sqrt(Math.max(0, v * v - dh * gravity)); w *= 1 - evaporate;
    }
  }
  return { wet, sed };
}
// Loose rock slides until it rests at its angle of repose.
export function slump(grid, { iters = 20, rest = 0.72, where = null, rate = 0.22 } = {}) {
  const { n, cell, d: h } = grid, lim = rest * cell;
  for (let it = 0; it < iters; it++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, w = where ? where[k] : 1; if (w <= 0) continue; for (const o of [k + 1, k + n]) { const df = h[k] - h[o], ad = Math.abs(df); if (ad > lim) { const m = (ad - lim) * rate * w * Math.sign(df); h[k] -= m; h[o] += m; } } }
}
