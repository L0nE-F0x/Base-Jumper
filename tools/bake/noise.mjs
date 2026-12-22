// Seeded gradient noise and friends. Everything in the landscape is built from these.
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Noise {
  constructor(seed = 1) {
    const rnd = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
    this.gx = new Float64Array(256); this.gy = new Float64Array(256);
    for (let i = 0; i < 256; i++) { const a = (i / 256) * Math.PI * 2; this.gx[i] = Math.cos(a); this.gy[i] = Math.sin(a); }
  }
  // 2D gradient noise, about -1..1
  n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255, p = this.p, gx = this.gx, gy = this.gy;
    const aa = p[p[X] + Y], ab = p[p[X] + Y + 1], ba = p[p[X + 1] + Y], bb = p[p[X + 1] + Y + 1];
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const x1 = gx[aa] * xf + gy[aa] * yf, x2 = gx[ba] * (xf - 1) + gy[ba] * yf;
    const y1 = gx[ab] * xf + gy[ab] * (yf - 1), y2 = gx[bb] * (xf - 1) + gy[bb] * (yf - 1);
    const a = x1 + u * (x2 - x1), b = y1 + u * (y2 - y1);
    return (a + v * (b - a)) * 1.55;
  }
  // 3D gradient noise, about -1..1
  n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const X = xi & 255, Y = yi & 255, Z = zi & 255, p = this.p;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10), w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    const g = (h, a, b, c) => { h &= 15; const m = h < 8 ? a : b, n = h < 4 ? b : h === 12 || h === 14 ? a : c; return ((h & 1) === 0 ? m : -m) + ((h & 2) === 0 ? n : -n); };
    const l = (t, a, b) => a + t * (b - a);
    return l(w,
      l(v, l(u, g(p[AA], xf, yf, zf), g(p[BA], xf - 1, yf, zf)), l(u, g(p[AB], xf, yf - 1, zf), g(p[BB], xf - 1, yf - 1, zf))),
      l(v, l(u, g(p[AA + 1], xf, yf, zf - 1), g(p[BA + 1], xf - 1, yf, zf - 1)), l(u, g(p[AB + 1], xf, yf - 1, zf - 1), g(p[BB + 1], xf - 1, yf - 1, zf - 1))));
  }
  fbm2(x, y, oct = 5, lac = 2.03, gain = 0.5) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * this.n2(x * f + i * 17.13, y * f - i * 9.71); n += a; a *= gain; f *= lac; }
    return s / n;
  }
  fbm3(x, y, z, oct = 4, lac = 2.03, gain = 0.5) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * this.n3(x * f + i * 17.13, y * f - i * 9.71, z * f + i * 5.3); n += a; a *= gain; f *= lac; }
    return s / n;
  }
  // ridged multifractal 0..1, sharp crests at 1
  ridged2(x, y, oct = 5, lac = 2.07, gain = 0.5, sharp = 2) {
    let a = 1, f = 1, s = 0, n = 0, w = 1;
    for (let i = 0; i < oct; i++) {
      let r = 1 - Math.abs(this.n2(x * f + i * 31.7, y * f + i * 11.9));
      r = Math.pow(Math.max(r, 0), sharp) * w; s += r * a; n += a; w = Math.min(1, Math.max(0, r * 1.7)); a *= gain; f *= lac;
    }
    return s / n;
  }
  // cellular noise in 3D: returns [F1, F2, cellId]
  worley3(x, y, z, out) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), p = this.p;
    let f1 = 9, f2 = 9, id = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const X = xi + i, Y = yi + j, Z = zi + k;
      const h = p[p[p[X & 255] + (Y & 255)] + (Z & 255)], h2 = p[h + 37], h3 = p[h2 + 91];
      const dx = X + h / 255 - x, dy = Y + h2 / 255 - y, dz = Z + h3 / 255 - z, d = dx * dx + dy * dy + dz * dz;
      if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d;
    }
    out[0] = Math.sqrt(f1); out[1] = Math.sqrt(f2); out[2] = id / 255; return out;
  }
  // broken rock: space is split into cells and each cell is one flat, randomly tilted slab. out: [slab height, distance to the nearest crack]
  slabs3(x, y, z, tilt, out) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), p = this.p; let f1 = 9, f2 = 9, id = 0, cx = 0, cy = 0, cz = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const X = xi + i, Y = yi + j, Z = zi + k, h = p[p[p[X & 255] + (Y & 255)] + (Z & 255)], h2 = p[h + 37], h3 = p[h2 + 91], dx = x - X - h / 255, dy = y - Y - h2 / 255, dz = z - Z - h3 / 255, d = dx * dx + dy * dy + dz * dz;
      if (d < f1) { f2 = f1; f1 = d; id = h; cx = dx; cy = dy; cz = dz; } else if (d < f2) f2 = d;
    }
    const a = this.p[id + 13] / 127.5 - 1, b = this.p[id + 71] / 127.5 - 1, c = this.p[id + 139] / 127.5 - 1; out[0] = id / 127.5 - 1 + tilt * (a * cx + b * cy + c * cz); out[1] = Math.sqrt(f2) - Math.sqrt(f1); return out;
  }
}

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// polynomial smooth min / max
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
