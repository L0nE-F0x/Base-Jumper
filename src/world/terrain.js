import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, ivec2, attribute, texture, textureLoad, uniform, varying, clamp, fract, mix, log2, length, floor, max, min, normalize, dot, smoothstep, cross, select, sign, abs } from 'three/tsl';
import { N, LEAF } from './build.js';
const G = 32;
// Smoothly sampled surface position. The landscape is a net of 2048 x 2048 points in space, not a height map, so cliffs keep their detail.
export function makeNet(world) {
  const pos = new THREE.DataTexture(world.P, N, N, THREE.RGBAFormat, THREE.FloatType); pos.minFilter = pos.magFilter = THREE.NearestFilter; pos.generateMipmaps = false; pos.needsUpdate = true;
  const nrm = new THREE.DataTexture(world.nrm, N, N, THREE.RGBAFormat, THREE.UnsignedByteType); nrm.minFilter = THREE.LinearMipmapLinearFilter; nrm.magFilter = THREE.LinearFilter; nrm.generateMipmaps = true; nrm.anisotropy = 8; nrm.needsUpdate = true;
  const at = (x, y) => textureLoad(pos, ivec2(int(clamp(x, 0, N - 1)), int(clamp(y, 0, N - 1))), int(0));
  const linear = Fn(([p]) => { const b = floor(p), f = p.sub(b).toVar(); return mix(mix(at(b.x, b.y), at(b.x.add(1), b.y), f.x), mix(at(b.x, b.y.add(1)), at(b.x.add(1), b.y.add(1)), f.x), f.y); });
  // Curves through the samples. Heights use slopes held within their neighbours, so a cliff edge can neither ring nor crack.
  const curve = Fn(([p0, p1, p2, p3, t]) => { const a = p1.sub(p0), b = p2.sub(p1).toVar(), c = p3.sub(p2), m1 = a.add(b).mul(0.5).toVar(), m2 = b.add(c).mul(0.5).toVar(); const l1 = select(a.y.mul(b.y).greaterThan(0), sign(b.y).mul(min(abs(m1.y), min(abs(a.y), abs(b.y)).mul(2.5))), float(0)), l2 = select(b.y.mul(c.y).greaterThan(0), sign(b.y).mul(min(abs(m2.y), min(abs(b.y), abs(c.y)).mul(2.5))), float(0)); m1.y.assign(l1); m2.y.assign(l2); const u = t.mul(t), w = u.mul(t), h = u.mul(3).sub(w.mul(2)); return p1.mul(float(1).sub(h)).add(p2.mul(h)).add(m1.mul(w.sub(u.mul(2)).add(t))).add(m2.mul(w.sub(u))); });
  const smooth = Fn(([p]) => { const b = floor(p).toVar(), t = p.sub(b).toVar(), row = (j) => curve(at(b.x.sub(1), b.y.add(j)), at(b.x, b.y.add(j)), at(b.x.add(1), b.y.add(j)), at(b.x.add(2), b.y.add(j)), t.x); return curve(row(-1), row(0), row(1), row(2), t.y); });
  return { pos, nrm, linear, smooth };
}
export class Terrain {
  constructor(world, net, buildFragment, { maxPatches = 6400 } = {}) {
    this.world = world; this.K = 105; this.budget = 2400; this.ease = 1; this.minLevel = -2; this.count = 0; this.tris = 0; this.cam = uniform(new THREE.Vector3()); this.uK = uniform(105);
    // spacing per box: the largest sample spacing inside
    this.sp = []; { const P = world.P; let n = N / LEAF, a = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a[j * n + i] = Math.max(P[((j * LEAF) * N + i * LEAF) * 4 + 3], P[(Math.min(j * LEAF + LEAF, N - 1) * N + Math.min(i * LEAF + LEAF, N - 1)) * 4 + 3]); this.sp.push(a); while (n > 1) { const m = n >> 1, b = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) b[j * m + i] = Math.max(a[j * 2 * n + i * 2], a[j * 2 * n + i * 2 + 1], a[(j * 2 + 1) * n + i * 2], a[(j * 2 + 1) * n + i * 2 + 1]); this.sp.push(b); a = b; n = m; } }
    const g = (this.geometry = new THREE.InstancedBufferGeometry()), v = [], ix = [], S = G + 3;
    for (let j = -1; j <= G + 1; j++) for (let i = -1; i <= G + 1; i++) { const sk = i < 0 || j < 0 || i > G || j > G ? 1 : 0; v.push(Math.min(Math.max(i, 0), G), sk, Math.min(Math.max(j, 0), G)); }
    for (let j = 0; j < S - 1; j++) for (let i = 0; i < S - 1; i++) { const a = j * S + i, b = a + 1, c = a + S, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(maxPatches * 4), 4); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('patchInfo', this.inst); g.instanceCount = 0; this.triPer = ix.length / 3;
    const grid = attribute('position', 'vec3'), patch = attribute('patchInfo', 'vec4'), m = (this.material = new THREE.NodeMaterial()); m.name = 'terrain';
    const vuv = varying(vec2(), 'v_tuv'), vpos = varying(vec3(), 'v_tpos'), vdist = varying(float(), 'v_tdist');
    m.positionNode = Fn(() => {
      const uv0 = patch.xy.add(grid.xz.mul(patch.z)).toVar(), p0 = net.linear(uv0).toVar(), d = length(p0.xyz.sub(this.cam)).toVar(), lod = log2(max(d, 1).div(this.uK.mul(p0.w))).toVar(), morph = clamp(lod.sub(patch.w).sub(0.35).div(0.6), 0, 1).toVar();
      const uv1 = uv0.sub(fract(grid.xz.mul(0.5)).mul(2).mul(patch.z).mul(morph)).toVar(), p = patch.z.lessThan(1.5).select(net.smooth(uv1), net.linear(uv1)).toVar();
      vuv.assign(uv1.add(0.5).div(N)); vdist.assign(d); const w = p.xyz.toVar(); if (this.displace) w.assign(this.displace(w, vuv, d)); w.y.subAssign(grid.y.mul(patch.z).mul(p.w).mul(1.6).add(grid.y.mul(0.3))); vpos.assign(w); return w;
    })();
    m.fragmentNode = buildFragment({ uv: vuv, pos: vpos, dist: vdist, net });
    const mesh = (this.mesh = new THREE.Mesh(g, m)); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 5; mesh.name = 'terrain';
    this.mat = new THREE.Matrix4(); this.pl = new Float32Array(16);
  }
  update(camera, lodPos = camera.position) {
    this.mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const e = this.mat.elements, pl = this.pl; // the four side planes only, so depth conventions do not matter
    for (let i = 0; i < 4; i++) { const r = i >> 1, s = i & 1 ? -1 : 1, a = e[3] + s * e[r], b = e[7] + s * e[4 + r], c = e[11] + s * e[8 + r], d = e[15] + s * e[12 + r], L = 1 / Math.hypot(a, b, c); pl[i * 4] = a * L; pl[i * 4 + 1] = b * L; pl[i * 4 + 2] = c * L; pl[i * 4 + 3] = d * L; }
    this.cam.value.copy(lodPos); // detail reaches less far when a view would need more pieces than the budget, so nothing is ever left out
    for (let n = 0; n < 7; n++) { this.k = this.K * this.ease; this.count = 0; this.visit(6, 0, 0, lodPos.x, lodPos.y, lodPos.z); if (this.count > this.budget * 1.08 && this.ease > 0.2) this.ease *= Math.max(0.72, Math.sqrt(this.budget / this.count)); else break; } this.uK.value = this.k; if (this.count < this.budget * 0.9 && this.ease < 1) this.ease = Math.min(1, this.ease * 1.006); this.geometry.instanceCount = this.count; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, this.count * 4); this.inst.needsUpdate = true; this.tris = this.count * this.triPer; }
  flatList(L) { // every patch at one level, for pictures taken from far away
    const n = N / G >> L, c = Math.pow(2, L); this.uK.value = 1e7; this.count = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.inst.array.set([i * G * c, j * G * c, c, L], this.count++ * 4); this.geometry.instanceCount = this.count; this.inst.clearUpdateRanges(); this.inst.needsUpdate = true; }
  visit(L, i, j, cx, cy, cz) {
    const l = L + 2, n = (N / LEAF) >> l, b = this.world.boxes[l], o = (j * n + i) * 6, x0 = b[o] - 2, y0 = b[o + 1] - 2, z0 = b[o + 2] - 2, x1 = b[o + 3] + 2, y1 = b[o + 4] + 2, z1 = b[o + 5] + 2, p = this.pl;
    for (let q = 0; q < 16; q += 4) { const a = p[q], c = p[q + 1], d = p[q + 2]; if (a * (a > 0 ? x1 : x0) + c * (c > 0 ? y1 : y0) + d * (d > 0 ? z1 : z0) + p[q + 3] < 0) return; }
    if (L > this.minLevel) { const dx = cx < x0 ? x0 - cx : cx > x1 ? cx - x1 : 0, dy = cy < y0 ? y0 - cy : cy > y1 ? cy - y1 : 0, dz = cz < z0 ? z0 - cz : cz > z1 ? cz - z1 : 0; const r = this.k * this.sp[l][j * n + i] * Math.pow(2, L); if (dx * dx + dy * dy + dz * dz < r * r) { this.visit(L - 1, i * 2, j * 2, cx, cy, cz); this.visit(L - 1, i * 2 + 1, j * 2, cx, cy, cz); this.visit(L - 1, i * 2, j * 2 + 1, cx, cy, cz); this.visit(L - 1, i * 2 + 1, j * 2 + 1, cx, cy, cz); return; } }
    const a = this.inst.array, c = this.count * 4; if (c >= a.length) return; const cell = Math.pow(2, L); a[c] = i * G * cell; a[c + 1] = j * G * cell; a[c + 2] = cell; a[c + 3] = L; this.count++;
  }
}
