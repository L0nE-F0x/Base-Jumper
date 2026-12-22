import { clamp } from './noise.mjs';
import { deflateSync, crc32 } from 'node:zlib'; import { writeFileSync } from 'node:fs';
export function writePNG(path, w, h, rgb) { // rgb: Uint8Array w*h*3
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'ascii'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}
// Map-style preview: hypsometric colour with a hillshade, so the shape can be judged at a glance.
export function mapPreview(path, grid, out = 1024, opt = {}) {
  const rgb = new Uint8Array(out * out * 3), s = ((grid.n - 1) * grid.cell) / out, lx = -0.75, ly = 0.55, lz = 0.35, ll = Math.hypot(lx, ly, lz);
  for (let y = 0; y < out; y++) for (let x = 0; x < out; x++) {
    const X = grid.x0 + (x + 0.5) * s, Z = grid.z0 + (y + 0.5) * s, e = Math.max(s, grid.cell);
    const h = grid.bilinear(X, Z), hx = (grid.bilinear(X + e, Z) - grid.bilinear(X - e, Z)) / (2 * e), hz = (grid.bilinear(X, Z + e) - grid.bilinear(X, Z - e)) / (2 * e);
    const nl = Math.hypot(hx, 1, hz), sh = Math.max(0, (-hx * lx + ly - hz * lz) / (nl * ll)), slope = 1 - 1 / nl;
    let c; if (h <= 0) c = [30, 62 + Math.max(-40, h * 0.3), 92 + Math.max(-50, h * 0.3)];
    else { const g = h < 600 ? [70, 105, 52] : [96, 100, 72], r = [128, 126, 122], sn = [238, 242, 248]; const k = clamp((slope - 0.18) / 0.2, 0, 1); c = g.map((v, i) => v + (r[i] - v) * k); const q = clamp((h - 950 - slope * 900) / 200, 0, 1); c = c.map((v, i) => v + (sn[i] - v) * q); const b = 0.28 + sh * 0.95; c = c.map((v) => v * b); }
    const o = (y * out + x) * 3; for (let i = 0; i < 3; i++) rgb[o + i] = clamp(c[i], 0, 255);
  }
  if (opt.paths) for (const { pts, col } of opt.paths) for (let i = 0; i < pts.length - 1; i++) { const [ax, , az] = pts[i], [bx, , bz] = pts[i + 1]; const L = Math.hypot(bx - ax, bz - az) / s; for (let t = 0; t <= L; t++) { const X = ax + ((bx - ax) * t) / L, Z = az + ((bz - az) * t) / L; const px = ((X - grid.x0) / s) | 0, py = ((Z - grid.z0) / s) | 0; for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) { const qx = px + a, qy = py + b; if (qx >= 0 && qy >= 0 && qx < out && qy < out) { const o = (qy * out + qx) * 3; rgb[o] = col[0]; rgb[o + 1] = col[1]; rgb[o + 2] = col[2]; } } } }
  writePNG(path, out, out, rgb);
}
