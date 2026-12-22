// Tiny software ray-marcher: lets the landscape be judged in perspective while it is still only numbers.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { writePNG } from './png.mjs'; import { Grid } from './grid.mjs'; import { clamp, sstep } from './noise.mjs';
import { fileURLToPath } from 'node:url';
const SUN = (() => { const [A, B] = (process.env.SUN || '255,31').split(',').map(Number), az = (A * Math.PI) / 180, el = (B * Math.PI) / 180; return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; })();
function render({ grids, cam, look, fov, w, h, y0, y1 }) {
  const gs = grids.map((g) => new Grid(g.n, g.x0, g.z0, g.cell, new Float32Array(g.sab)));
  const H = (x, z) => { for (const g of gs) if (g.inside(x, z, g.cell * 2)) return g.bilinear(x, z); return -300; };
  const f = [look[0] - cam[0], look[1] - cam[1], look[2] - cam[2]], fl = Math.hypot(...f); for (let i = 0; i < 3; i++) f[i] /= fl;
  const r = [-f[2], 0, f[0]], rl = Math.hypot(...r); for (let i = 0; i < 3; i++) r[i] /= rl; const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const T = Math.tan((fov * Math.PI) / 360), out = new Uint8Array(w * (y1 - y0) * 3);
  for (let py = y0; py < y1; py++) for (let px = 0; px < w; px++) {
    const a = ((px + 0.5) / w * 2 - 1) * T * (w / h), b = (1 - (py + 0.5) / h * 2) * T; let d = [f[0] + r[0] * a + u[0] * b, f[1] + u[1] * b, f[2] + r[2] * a + u[2] * b]; const dl = Math.hypot(...d); d = d.map((v) => v / dl);
    let t = 1, pt = 0, hit = false, water = false; for (let i = 0; i < 900 && t < 42000; i++) { const x = cam[0] + d[0] * t, y = cam[1] + d[1] * t, z = cam[2] + d[2] * t; if (y > 2600 && d[1] >= 0) break; const g = Math.max(H(x, z), 0), c = y - g; if (c < 0) { let lo = pt, hi = t; for (let q = 0; q < 12; q++) { const m = (lo + hi) / 2; if (cam[1] + d[1] * m < Math.max(H(cam[0] + d[0] * m, cam[2] + d[2] * m), 0)) hi = m; else lo = m; } t = hi; hit = true; break; } pt = t; t += Math.max(c * 0.28, 0.6 + t * 0.0022); }
    const sunDot = Math.max(0, d[0] * SUN[0] + d[1] * SUN[1] + d[2] * SUN[2]); const k = clamp(d[1] * 2.2, 0, 1); let sky = [0.62 - 0.4 * k, 0.74 - 0.32 * k, 0.88 - 0.14 * k].map((v, i) => v + [0.5, 0.38, 0.2][i] * Math.pow(sunDot, 8)), c = sky;
    if (hit) { const x = cam[0] + d[0] * t, y = cam[1] + d[1] * t, z = cam[2] + d[2] * t, h0 = H(x, z), e = Math.max(2.1, t * 0.0012), hx = (H(x + e, z) - H(x - e, z)) / (2 * e), hz = (H(x, z + e) - H(x, z - e)) / (2 * e), nl = Math.hypot(hx, 1, hz); let nx = -hx / nl, ny = 1 / nl, nz = -hz / nl; water = h0 <= 0.02;
      let alb; if (water) { nx = 0; ny = 1; nz = 0; alb = [0.03, 0.09, 0.12]; } else { const s = ny; const grass = h0 < 700 ? [0.10, 0.17, 0.05] : [0.17, 0.18, 0.09], rock = [0.30, 0.29, 0.28]; const g = sstep(0.58, 0.78, s); alb = rock.map((v, i) => v + (grass[i] - v) * g); const sn = sstep(1330, 1560, h0) * sstep(0.62, 0.8, s); alb = alb.map((v, i) => v + ([0.85, 0.88, 0.93][i] - v) * sn); }
      let sh = 1; { let q = 6; for (let i = 0; i < 70; i++) { const Y = y + SUN[1] * q + 1; if (Y > 2200) break; if (H(x + SUN[0] * q, z + SUN[2] * q) > Y) { sh = 0; break; } q += 8 + q * 0.09; } }
      const dl2 = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) * sh; c = alb.map((v, i) => v * (dl2 * [3.3, 2.95, 2.4][i] + (0.45 + 0.55 * ny) * [0.42, 0.55, 0.78][i])); if (water) { const fr = 0.04 + 0.96 * Math.pow(1 - Math.max(0, -d[1]), 5); c = c.map((v, i) => v * (1 - fr) + [0.5, 0.62, 0.78][i] * fr); }
      const fg = 1 - Math.exp(-t / 17000); c = c.map((v, i) => v * (1 - fg) + sky[i] * fg * 0.95); }
    const o = ((py - y0) * w + px) * 3; for (let i = 0; i < 3; i++) { const v = c[i] * 0.62; out[o + i] = 255 * Math.pow(clamp((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14), 0, 1), 1 / 2.2); }
  }
  return out;
}
if (!isMainThread && workerData?.p3d) { parentPort.postMessage(render(workerData)); }
export async function shot(path, grids, cam, look, fov = 60, w = 960, h = 540, parts = 24) {
  const gs = grids.map((g) => { let sab = g._sab; if (!sab || g._src !== g.d) { sab = new SharedArrayBuffer(g.d.length * 4); new Float32Array(sab).set(g.d); g._sab = sab; g._src = g.d; } return { n: g.n, x0: g.x0, z0: g.z0, cell: g.cell, sab }; });
  const jobs = []; for (let p = 0; p < parts; p++) { const y0 = Math.floor((p * h) / parts), y1 = Math.floor(((p + 1) * h) / parts); jobs.push(new Promise((res, rej) => { const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { p3d: 1, grids: gs, cam, look, fov, w, h, y0, y1 } }); wk.on('message', (m) => res({ y0, m })); wk.on('error', rej); })); }
  const rgb = new Uint8Array(w * h * 3); for (const { y0, m } of await Promise.all(jobs)) rgb.set(m, y0 * w * 3); writePNG(path, w, h, rgb);
}
