// Small lossy codec for smooth 2D fields: CDF 9/7 wavelet, uniform quantiser, context-modelled range coder.
// The encoder runs at bake time, the decoder in the browser.
const A = -1.586134342, B = -0.05298011854, C = 0.8829110762, D = 0.4435068522, K = 1.149604398;
function fwd1(a, n, t) {
  const m = n - 1; const at = (i) => a[i < 0 ? -i : i > m ? 2 * m - i : i];
  for (const [s, c] of [[1, A], [0, B], [1, C], [0, D]]) for (let i = s; i < n; i += 2) a[i] += c * (at(i - 1) + at(i + 1));
  const h = (n + 1) >> 1; for (let i = 0; i < n; i++) t[i & 1 ? h + (i >> 1) : i >> 1] = i & 1 ? a[i] * K * 0.5 * 2 / 1.0 : a[i] / K; for (let i = 0; i < n; i++) a[i] = t[i];
}
function inv1(a, n, t) {
  const h = (n + 1) >> 1, ik = 1 / K, m = n - 1; for (let i = 0; i < h; i++) t[i << 1] = a[i] * K; for (let i = h; i < n; i++) t[((i - h) << 1) + 1] = a[i] * ik;
  let l, r; const step = (s, c) => { for (let i = s; i < n; i += 2) { l = i === 0 ? t[1] : t[i - 1]; r = i === m ? t[m - 1] : t[i + 1]; t[i] -= c * (l + r); } };
  step(0, D); step(1, C); step(0, B); step(1, A); for (let i = 0; i < n; i++) a[i] = t[i];
}
function wave(d, n, levels, inverse) {
  const line = new Float32Array(n + 8), t = new Float32Array(n + 8), S = 16, blk = new Float32Array(n * S), sizes = []; for (let l = 0, s = n; l < levels; l++) { sizes.push(s); s = (s + 1) >> 1; }
  const f = inverse ? inv1 : fwd1; if (inverse) sizes.reverse();
  for (const s of sizes) {
    const rows = () => { for (let j = 0; j < s; j++) { const v = d.subarray(j * n, j * n + s); f(v, s, t); } };
    const cols = () => { for (let i = 0; i < s; i += S) { const w = Math.min(S, s - i); for (let j = 0; j < s; j++) for (let q = 0; q < w; q++) blk[q * s + j] = d[j * n + i + q]; for (let q = 0; q < w; q++) f(blk.subarray(q * s, q * s + s), s, t); for (let j = 0; j < s; j++) for (let q = 0; q < w; q++) d[j * n + i + q] = blk[q * s + j]; } };
    if (inverse) { cols(); rows(); } else { rows(); cols(); }
  }
}
class Enc { constructor() { this.o = []; this.low = 0; this.range = 0xffffffff; this.cache = 0; this.csz = 1; }
  shift() { if (this.low < 0xff000000 || this.low >= 0x100000000) { const c = this.low >= 0x100000000 ? 1 : 0; let v = this.cache; do { this.o.push((v + c) & 255); v = 255; } while (--this.csz); this.cache = Math.floor(this.low / 0x1000000) & 255; } this.csz++; this.low = (this.low % 0x1000000) * 256; }
  bit(P, i, b) { const p = P[i], bd = (this.range >>> 11) * p; if (!b) { this.range = bd; P[i] = p + ((2048 - p) >> 5); } else { this.low += bd; this.range -= bd; P[i] = p - (p >> 5); } while (this.range < 0x1000000) { this.range = (this.range * 256) >>> 0; this.shift(); } }
  raw(b) { this.range = this.range >>> 1; if (b) this.low += this.range; while (this.range < 0x1000000) { this.range = (this.range * 256) >>> 0; this.shift(); } }
  end() { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.o); } }
class Dec { constructor(b, p) { this.b = b; this.p = p + 1; this.range = 0xffffffff; this.code = 0; for (let i = 0; i < 4; i++) this.code = ((this.code << 8) | b[this.p++]) >>> 0; }
  bit(P, i) { const p = P[i], bd = (this.range >>> 11) * p; let r; if (this.code < bd) { this.range = bd; P[i] = p + ((2048 - p) >> 5); r = 0; } else { this.range -= bd; this.code -= bd; P[i] = p - (p >> 5); r = 1; } while (this.range < 0x1000000) { this.range = (this.range * 256) >>> 0; this.code = ((this.code << 8) | this.b[this.p++]) >>> 0; } return r; }
  raw() { this.range = this.range >>> 1; let r = 0; if (this.code >= this.range) { this.code -= this.range; r = 1; } while (this.range < 0x1000000) { this.range = (this.range * 256) >>> 0; this.code = ((this.code << 8) | this.b[this.p++]) >>> 0; } return r; } }
const CTX = new Uint8Array(64); for (let i = 0; i < 64; i++) CTX[i] = i === 0 ? 0 : i < 2 ? 1 : i < 3 ? 2 : i < 5 ? 3 : i < 7 ? 4 : i < 10 ? 5 : i < 15 ? 6 : i < 24 ? 7 : i < 40 ? 8 : 9;
// visit every coefficient, coarse to fine; io(q, index, contextBase, ctx) codes one value
function scan(q, n, levels, code) {
  const s = [n]; for (let l = 0; l < levels; l++) s.push((s[l] + 1) >> 1);
  const band = (x0, y0, x1, y1, base, px, py) => { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = j * n + i; let m = 0; if (i > x0) { const v = q[k - 1]; m += 2 * (v < 0 ? -v : v); } if (j > y0) { let v = q[k - n]; m += 2 * (v < 0 ? -v : v); if (i > x0) { v = q[k - n - 1]; m += v < 0 ? -v : v; } if (i < x1 - 1) { v = q[k - n + 1]; m += v < 0 ? -v : v; } } if (px >= 0) { const v = q[(py + ((j - y0) >> 1)) * n + px + ((i - x0) >> 1)]; m += 2 * (v < 0 ? -v : v); } code(k, base, CTX[m > 63 ? 63 : m]); } };
  band(0, 0, s[levels], s[levels], 0, -1, -1);
  for (let l = levels; l > 0; l--) { const a = s[l], b = s[l - 1], c = l < levels ? s[l + 1] : -1, base = 1 + Math.min(l - 1, 5) * 3; band(a, 0, b, a, base, c >= 0 ? c : -1, 0); band(0, a, a, b, base + 1, c >= 0 ? 0 : -1, c); band(a, a, b, b, base + 2, c >= 0 ? c : -1, c); }
}
const models = () => ({ z: new Uint16Array(19 * 10).fill(1024), u: new Uint16Array(19 * 10 * 15).fill(1024), g: new Uint16Array(24).fill(1024) });
export function encodeField(src, n, step, { levels = 6, dead = 0.62 } = {}) {
  const d = Float32Array.from(src), q = new Int32Array(n * n); wave(d, n, levels, false);
  for (let k = 0; k < n * n; k++) { const v = d[k] / step, a = Math.abs(v); q[k] = a < dead ? 0 : Math.sign(v) * Math.floor(a + 0.5 - (a < 1.6 ? 0.08 : 0)); }
  const e = new Enc(), M = models();
  scan(q, n, levels, (k, base, c) => { const v = q[k], z = base * 10 + c; if (v === 0) { e.bit(M.z, z, 0); return; } e.bit(M.z, z, 1); e.raw(v < 0 ? 1 : 0); let a = Math.abs(v) - 1, i = 0; const u = z * 15; while (i < 14 && a > 0) { e.bit(M.u, u + i, 1); a--; i++; } if (i < 14) e.bit(M.u, u + i, 0); else { a++; let b = 31 - Math.clz32(a); for (let t = 0; t < b; t++) e.bit(M.g, t, 1); e.bit(M.g, b, 0); for (let t = b - 1; t >= 0; t--) e.raw((a >> t) & 1); } });
  const body = e.end(), out = new Uint8Array(16 + body.length), dv = new DataView(out.buffer); dv.setUint32(0, n, true); dv.setFloat32(4, step, true); dv.setUint32(8, levels, true); dv.setUint32(12, body.length, true); out.set(body, 16); return out;
}
export function decodeField(bytes, off = 0) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset + off), n = dv.getUint32(0, true), step = dv.getFloat32(4, true), levels = dv.getUint32(8, true), len = dv.getUint32(12, true);
  const q = new Int32Array(n * n), r = new Dec(bytes, off + 16), M = models();
  scan(q, n, levels, (k, base, c) => { const z = base * 10 + c; if (!r.bit(M.z, z)) return; const neg = r.raw(); let a = 1, i = 0; const u = z * 15; while (i < 14 && r.bit(M.u, u + i)) { a++; i++; } if (i === 14) { let b = 0; while (r.bit(M.g, b)) b++; let v = 1; for (let t = 0; t < b; t++) v = (v << 1) | r.raw(); a += v - 1; } q[k] = neg ? -a : a; });
  const d = new Float32Array(n * n); for (let k = 0; k < n * n; k++) { const v = q[k]; if (v) d[k] = (v > 0 ? v - (v === 1 ? -0.02 : 0.04) : v + (v === -1 ? -0.02 : 0.04)) * step; }
  wave(d, n, levels, true); return { n, data: d, size: 16 + len };
}
