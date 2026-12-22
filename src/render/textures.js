// Every surface texture is painted by the graphics card while loading: rock, turf and stones. Tiles hold (slope x, slope y, height, tint).
import * as THREE from 'three/webgpu';
import { Fn, float, vec2, vec3, vec4, uv, texture, textureLevel, mix, fract, abs, max, min, smoothstep, clamp, pow, normalize, sin, cos, floor, dot } from 'three/tsl';
import { pn2, pfbm2, cells2, hash2 } from './noise.js';
const quad = new THREE.QuadMesh();
export function paint(renderer, rt, node) { const m = new THREE.NodeMaterial(); m.fragmentNode = node; m.depthTest = m.depthWrite = false; quad.material = m; const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(old); m.dispose(); }
export const target = (w, h, o = {}) => { const { type = THREE.HalfFloatType, format = THREE.RGBAFormat, mips = false, wrap = THREE.RepeatWrapping, linear = true, aniso = 1 } = o; const rt = new THREE.RenderTarget(w, h, { type, format, depthBuffer: false, samples: 0, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : linear ? THREE.LinearFilter : THREE.NearestFilter, magFilter: linear ? THREE.LinearFilter : THREE.NearestFilter, wrapS: wrap, wrapT: wrap }); rt.texture.anisotropy = aniso; return rt; };

const rockField = Fn(() => {
  const p = uv().toVar(), w = vec2(pfbm2(p.mul(4), 4, 4, 11), pfbm2(p.mul(4), 4, 4, 23)).mul(0.055).toVar(), q = p.add(w.mul(0.42)).toVar();
  const a = cells2(q.mul(vec2(4, 5)), vec2(4, 5), 3, 1.7).toVar(), b = cells2(q.mul(vec2(11, 13)).add(w.mul(2.5)), vec2(11, 13), 5, 1.7).toVar(), c = cells2(q.mul(vec2(27, 31)), vec2(27, 31), 7, 1.5).toVar(), d = cells2(q.mul(vec2(70, 78)), vec2(70, 78), 9, 1.4).toVar();
  const rough = pfbm2(p.mul(16), 16, 6, 31, 0.66).toVar(), big = pfbm2(p.mul(3), 3, 3, 41).toVar();
  const crack = (g, s) => float(1).sub(smoothstep(0, s, g)); const cr = crack(a.y, 0.020).mul(0.75).add(crack(b.y, 0.032).mul(0.5).mul(smoothstep(-0.2, 0.4, big))).add(crack(c.y, 0.05).mul(0.22)).toVar();
  const h = a.w.mul(0.42).add(b.w.mul(0.22)).add(c.w.mul(0.10)).add(d.w.mul(0.035)).add(rough.mul(0.27)).add(big.mul(0.10)).sub(cr.mul(0.45));
  // mineral bands and speckle
  const f = pn2(vec2(p.x.mul(3).add(w.y.mul(14)), p.y.mul(38).add(p.x.mul(9)).add(w.x.mul(16))), vec2(3, 1e4), 51), band = pfbm2(vec2(p.x.mul(6), p.y.mul(46).add(p.x.mul(12)).add(w.x.mul(18))), vec2(6, 1e4), 3, 57), sp = hash2(floor(p.mul(1024)), 61).x;
  const t = float(0.5).add(band.mul(0.15)).add(a.z.sub(0.5).mul(0.22)).add(b.z.sub(0.5).mul(0.24)).add(c.z.sub(0.5).mul(0.12)).add(rough.mul(0.34)).add(sp.sub(0.5).mul(0.28)).sub(cr.mul(0.40)).add(f.mul(0.06)); return vec4(h, t, 0, 1);
});
// rock worn flat by the ice: thin sheets, a few long cracks, fine grain
const slabField = Fn(() => {
  const p = uv().toVar(), w = vec2(pfbm2(p.mul(3), 3, 5, 71), pfbm2(p.mul(3), 3, 5, 83)).toVar(), q = p.add(w.mul(0.035)).toVar(); const big = pfbm2(p.add(w.mul(0.05)).mul(2), 2, 6, 91, 0.55).toVar(), rough = pfbm2(p.mul(24), 24, 5, 97, 0.62).toVar(), grain = pfbm2(p.mul(150), 150, 2, 99, 0.6).toVar();
  const s = big.mul(7).add(rough.mul(0.35)).toVar(), sheet = floor(s).add(smoothstep(0.90, 1, fract(s))).div(7).toVar(), lip = smoothstep(0.80, 0.93, fract(s)).mul(smoothstep(1.0, 0.95, fract(s)));
  const a = cells2(q.mul(vec2(2, 5)).add(vec2(q.y.mul(1), 0)), vec2(2, 5), 13, 0).toVar(), b = cells2(q.add(w.mul(0.03)).mul(vec2(7, 6)), vec2(7, 6), 17, 0).toVar(); const line = (g, k) => float(1).sub(smoothstep(0, k, g)); const cr = line(a.y, 0.022).add(line(b.y, 0.028).mul(0.55).mul(smoothstep(0.05, 0.3, big.add(rough.mul(0.4))))).toVar();
  const pit = smoothstep(0.35, 0.7, pfbm2(p.mul(40), 40, 3, 103)).toVar(); const h = sheet.mul(0.42).add(big.mul(0.16)).add(rough.mul(0.060)).add(grain.mul(0.020)).sub(cr.mul(0.20)).sub(pit.mul(0.03));
  const sp = hash2(floor(p.mul(1024)), 63).x, vein = pfbm2(vec2(p.x.mul(5).add(w.y.mul(3)), p.y.mul(40).add(p.x.mul(20)).add(w.x.mul(12))), vec2(5, 1e4), 3, 107); const t = float(0.56).add(b.z.sub(0.5).mul(0.10)).add(a.z.sub(0.5).mul(0.14)).add(rough.mul(0.22)).add(sp.sub(0.5).mul(0.30)).add(vein.mul(0.10)).sub(cr.mul(0.42)).sub(lip.mul(0.16)).sub(pit.mul(0.10)); return vec4(h, t, 0, 1);
});
const turfField = Fn(() => {
  const p = uv().toVar(), w = vec2(pfbm2(p.mul(6), 6, 3, 13), pfbm2(p.mul(6), 6, 3, 17)).mul(0.03), q = p.add(w).toVar(); const a = cells2(q.mul(17), vec2(17), 3, 0.6).toVar(), b = cells2(q.mul(41), vec2(41), 5, 0.6).toVar(), c = cells2(q.mul(96), vec2(96), 8, 0.4).toVar();
  const big = pfbm2(p.mul(4), 4, 5, 29, 0.55).toVar(), fine = pfbm2(p.mul(vec2(120, 90)), vec2(120, 90), 3, 37, 0.7).toVar(); const dome = (x) => float(1).sub(x.mul(x)).max(0);
  const h = dome(a.x.mul(1.1)).mul(0.36).add(dome(b.x.mul(1.1)).mul(0.24)).add(dome(c.x).mul(0.12)).add(big.mul(0.34)).add(fine.mul(0.2)); const t = float(0.5).add(big.mul(0.42)).add(a.z.sub(0.5).mul(0.3)).add(b.z.sub(0.5).mul(0.24)).add(fine.mul(0.32)); return vec4(h, t, 0, 1);
});
const stoneField = Fn(() => {
  const p = uv().toVar(), w = vec2(pfbm2(p.mul(9), 9, 3, 13), pfbm2(p.mul(9), 9, 3, 19)).mul(0.03), q = p.add(w).toVar(), h = float(0).toVar(), t = float(0.35).toVar();
  for (const [n, s, k, sd] of [[90, 0.16, 1.05, 3], [44, 0.32, 0.9, 5], [21, 0.56, 0.72, 7], [9, 0.9, 0.42, 9]]) { const c = cells2(q.mul(n), vec2(n), sd, 1.1).toVar(); const e = smoothstep(0.02, 0.34, c.y).mul(c.z.greaterThan(1 - k).select(1, 0)), v = e.mul(s).mul(c.w.mul(0.25).add(0.75)).mul(float(1).sub(c.x.mul(c.x).mul(0.4))).toVar(), up = v.greaterThan(h); t.assign(up.select(c.z.mul(1.7).fract().mul(0.6).add(0.25), t)); h.assign(max(h, v)); }
  const f = pfbm2(p.mul(64), 64, 4, 41, 0.6); return vec4(h.add(f.mul(0.07)), t.add(f.mul(0.2)), 0, 1);
});
export function makeTextures(renderer, { size = 1024 } = {}) {
  const field = target(size, size), make = (node, bump) => { paint(renderer, field, node()); const out = target(size, size, { type: THREE.UnsignedByteType, mips: true, aniso: 8 }), T = field.texture, e = 1 / size; paint(renderer, out, Fn(() => { const s = (x, y) => textureLevel(T, uv().add(vec2(x, y).mul(e)), 0).x, c = textureLevel(T, uv(), 0).toVar(); const dx = s(1, 0).sub(s(-1, 0)).add(s(1, 1).sub(s(-1, 1)).mul(0.5)).add(s(1, -1).sub(s(-1, -1)).mul(0.5)).mul(size / 4 * bump), dy = s(0, 1).sub(s(0, -1)).add(s(1, 1).sub(s(1, -1)).mul(0.5)).add(s(-1, 1).sub(s(-1, -1)).mul(0.5)).mul(size / 4 * bump); const n = normalize(vec3(dx.negate(), dy.negate(), 1)); return vec4(n.xy.mul(0.5).add(0.5), clamp(c.x.mul(0.45).add(0.5), 0, 1), clamp(c.y, 0, 1)); })()); return out.texture; };
  const r = { rock: make(rockField, 0.075), turf: make(turfField, 0.045), stone: make(stoneField, 0.05), slab: make(slabField, 0.08) }; field.dispose(); return r;
}
// soft cloud pattern for the shadows that wander over the mountains
export function makeCloudShadow(renderer) { const t = target(512, 512, { type: THREE.UnsignedByteType, mips: true }); paint(renderer, t, Fn(() => { const p = uv(), w = vec2(pfbm2(p.mul(3), 3, 4, 5), pfbm2(p.mul(3), 3, 4, 9)).mul(0.12), n = pfbm2(p.add(w).mul(4), 4, 5, 21, 0.52); return vec4(vec3(smoothstep(-0.02, 0.34, n)), 1); })()); return t.texture; }
