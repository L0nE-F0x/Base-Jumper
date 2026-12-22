// One light for the whole world: sun, mountain shadows, cloud shadows, sky light and haze. Every material uses these functions.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, float, int, vec2, vec3, vec4, ivec2, uniform, texture, textureLoad, textureLevel, exp, max, min, mix, clamp, smoothstep, dot, normalize, length, abs, fract, floor, screenCoordinate, select, pow, cameraPosition, reflect } from 'three/tsl';
import { NEAR_N, NEAR_CELL, NEAR_X0, NEAR_Z0, FAR_N, FAR_CELL, FAR_0 } from '../world/build.js'; import { dirToUv } from './sky.js';
export class Env {
  constructor(world, sky, cloudTex) {
    this.sky = sky; const rg = (a, b, n) => { const d = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { d[i * 2] = b[i]; d[i * 2 + 1] = a[i]; } const t = new THREE.DataTexture(d, n, n, THREE.RGFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.sNear = rg(world.sun.near[0], world.sun.near[1], NEAR_N); this.sFar = rg(world.sun.far[0], world.sun.far[1], FAR_N);
    { const n = FAR_N, d = new Uint16Array(n * n), h = THREE.DataUtils.toHalfFloat, a = world.sun.far[0], b = world.sun.far[1]; for (let i = 0; i < n * n; i++) d[i] = h(Math.max(-1000, Math.min(4000, (a[i] + b[i]) / 2))); const t = (this.sSoft = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
    this.sunDir = vec3(...sky.sunDir); this.sunCol = uniform(new THREE.Color(5.5, 3.02, 1.32)); this.skyUp = uniform(new THREE.Color(0.51, 0.705, 0.93)); this.skySide = uniform(new THREE.Color(0.38, 0.465, 0.58)); this.bounce = uniform(new THREE.Color(0.16, 0.16, 0.14)); this.time = sky.time; this.hazeAmt = uniform(1); this.shafts = uniform(5); this.cloud = cloudTex;
    // the flyer's own shadow: a small picture taken from the sun
    this.shTex = null; this.shRes = 1024; this.shPos = uniform(new THREE.Vector3(0, -1e5, 0)); this.shSize = uniform(9); const s = new THREE.Vector3(...sky.sunDir), rx = new THREE.Vector3(0, 1, 0).cross(s).normalize(), ry = s.clone().cross(rx); this.shX = vec3(rx.x, rx.y, rx.z); this.shY = vec3(ry.x, ry.y, ry.z); this.shRight = rx; this.shUp = ry;
    this.build();
  }
  build() {
    const S = this, tapN = (x, y) => textureLoad(S.sNear, ivec2(int(x), int(y)), int(0)).xy, tapF = (x, y) => textureLoad(S.sFar, ivec2(int(x), int(y)), int(0)).xy;
    const bil = (tap, n) => Fn(([g]) => { const q = clamp(g, 0, n - 1.001).toVar(), b = floor(q).toVar(), f = q.sub(b).toVar(); return mix(mix(tap(b.x, b.y), tap(b.x.add(1), b.y), f.x), mix(tap(b.x, b.y.add(1)), tap(b.x.add(1), b.y.add(1)), f.x), f.y); }); const nearS = bil(tapN, NEAR_N), farS = bil(tapF, FAR_N);
    // 0 in the shadow of a mountain or a tree, 1 in the sun
    this.sunlit = Fn(([p]) => { const g = p.xz.sub(vec2(NEAR_X0, NEAR_Z0)).div(NEAR_CELL).toVar(), s = vec2(0).toVar(); If(g.x.greaterThan(2).and(g.y.greaterThan(2)).and(g.x.lessThan(NEAR_N - 3)).and(g.y.lessThan(NEAR_N - 3)), () => { s.assign(nearS(g)); }).Else(() => { s.assign(farS(p.xz.sub(FAR_0).div(FAR_CELL))); }); return smoothstep(s.x.sub(0.6), max(s.y, s.x.add(1.2)), p.y.add(0.5)); });
    this.cloudShade = Fn(([p]) => { const q = p.xz.sub(this.sunDir.xz.mul(p.y.div(this.sunDir.y))).div(9200).add(vec2(this.time.mul(0.0011), this.time.mul(0.0004))), core = smoothstep(1500, 5200, length(p.xz.sub(vec2(100, 300)))); return float(1).sub(textureLevel(this.cloud, q, 1).x.mul(mix(0.32, 0.84, core))); });
    this.flyerShade = Fn(([p]) => { if (!this.shTex) return float(1); const r = p.sub(this.shPos).toVar(), t = dot(r, this.sunDir).negate().toVar(), out = float(1).toVar(), u = vec2(dot(r, this.shX), dot(r, this.shY)).div(this.shSize).toVar(); If(t.greaterThan(1.2).and(abs(u.x).lessThan(1)).and(abs(u.y).lessThan(1)), () => { const s = vec2(u.x, u.y).mul(0.5).add(0.5), lod = clamp(t.div(16).add(0.4), 0, 5), a = textureLevel(this.shTex, vec2(s.x, s.y.oneMinus()), lod).a; out.assign(float(1).sub(a.mul(clamp(float(1.02).sub(t.div(520)), 0, 1)))); }); return out; });
    // the flyer's shadow on the flyer: the picture from the sun also holds how near each thing is
    this.selfShade = Fn(([p, n]) => { if (!this.shTex) return float(1); const r = p.add(n.mul(this.shSize.mul(0.0045))).sub(this.shPos).toVar(), t = dot(r, this.sunDir), g = vec2(dot(r, this.shX), dot(r, this.shY).negate()).div(this.shSize).mul(0.5).add(0.5).mul(this.shRes).sub(0.5).toVar(), b = floor(g).toVar(), f = g.sub(b).toVar(), T = (x, y) => { const q = textureLoad(this.shTex, ivec2(int(clamp(b.x.add(x), 0, this.shRes - 1)), int(clamp(b.y.add(y), 0, this.shRes - 1))), int(0)); return select(q.a.greaterThan(0.5).and(q.r.greaterThan(t.add(this.shSize.mul(0.006)))), float(0), float(1)); }; return mix(mix(T(0, 0), T(1, 0), f.x), mix(T(0, 1), T(1, 1), f.x), f.y); });
    // what a shiny thing sees: sky above, a quiet valley below
    this.around = (d, soft) => { const up = normalize(vec3(d.x, max(d.y, 0.02), d.z)), s = soft ? this.softSky(up) : this.skyAt(up); return mix(vec3(0.115, 0.135, 0.120), s, smoothstep(-0.10, 0.03, d.y)); };
    this.sun = Fn(([p]) => this.sunlit(p).mul(this.cloudShade(p)).mul(this.flyerShade(p)));
    // light falling on a dull surface; sky = how much of the sky it sees
    this.diffuse = Fn(([n, sky, sun]) => { const up = n.y.mul(0.5).add(0.5), a = mix(this.skySide, this.skyUp, up.mul(up)).mul(sky), b = this.bounce.mul(float(1.25).sub(sky.mul(0.75))).mul(float(1).sub(up.mul(0.75))); return a.add(b).add(this.sunCol.mul(max(dot(n, this.sunDir), 0)).mul(sun)); });
    this.skyAt = Fn(([d]) => this.sky.weather(d).xyz); this.softSky = Fn(([d]) => textureLevel(this.sky.soft.texture, dirToUv(d), 0).xyz);
    this.hazeAt = Fn(([d]) => textureLevel(this.sky.haze.texture, vec2(dirToUv(normalize(vec3(d.x, 0, d.z))).x, clamp(d.y.mul(1.6), 0.02, 0.98)), 0).xyz);
    const seg = (b, H, h0, h1, L) => { const d = h1.sub(h0), e0 = exp(max(h0, -50).div(-H)), e1 = exp(max(h1, -50).div(-H)), m = select(abs(d).lessThan(4), e0, e0.sub(e1).mul(H).div(select(abs(d).lessThan(4), float(4), d))); return L.mul(m).mul(b); };
    // haze between the eye and p, with the shadows of the mountains drawn into it
    this.fog = Fn(([col, p]) => { const v = p.sub(cameraPosition).toVar(), L = length(v).toVar(), d = v.div(L).toVar(), h0 = cameraPosition.y, h1 = p.y; const ray = seg(1, 8000, h0, h1, L).toVar(), mie = seg(1, 1300, h0, h1, L).toVar(), low = seg(1, 240, h0, h1, L).toVar(); const od = vec3(5.8e-6, 13.5e-6, 33.1e-6).mul(ray.mul(1.35)).add(mie.mul(2.7e-5)).add(vec3(5.7e-5, 6.2e-5, 7.3e-5).mul(low)).mul(this.hazeAmt).toVar(), T = exp(od.negate()).toVar(); const forward = pow(max(dot(d,this.sunDir),0),12).toVar();
      const c = mix(vec3(0.53,0.71,0.92), this.hazeAt(d), forward.mul(0.51).add(0.15)).toVar();
      const vis = float(1).toVar(); If(this.shafts.greaterThan(0.5).and(L.greaterThan(500)), () => { vis.assign(0); const n = this.shafts.toVar(), j = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)), F = min(L, 14000).toVar(); Loop(int(6), ({ i }) => { If(float(i).lessThan(n), () => { const t = float(i).add(j.mul(0.22).add(0.39)).div(n), q = cameraPosition.add(d.mul(F.mul(t))).toVar(); const s = textureLevel(this.sSoft, q.xz.sub(FAR_0).div(FAR_CELL).add(0.5).div(FAR_N), 0).x; vis.addAssign(smoothstep(-145, 165, q.y.sub(s)).div(n)); }); }); vis.assign(mix(1, vis, smoothstep(500, 1800, L))); });
      const air = col.mul(T).add(c.mul(float(1).sub(T)).mul(vis.mul(0.61).add(0.39))).toVar();
      // Wind-blown inversions. Integrate a vertical density profile along the ray
      // and modulate it at the point where the ray passes closest to the layer.
      If(L.greaterThan(250), () => {
        const t = min(1,float(3600).div(L)).mul(mix(0.46,0.81,smoothstep(200,1000,h0)));
        const x = cameraPosition.xz.add(v.xz.mul(t)).add(this.time.mul(vec2(6,2))).toVar();
        const bank = textureLevel(this.cloud, x.div(3700), 1).r.mul(0.73).add(textureLevel(this.cloud,x.div(980),1).r.mul(0.32));
        const depth = seg(0.00044, 185, h0, h1, min(7800,L)).mul(mix(bank,0.37,smoothstep(3200,8300,L))).mul(smoothstep(250,1050,L));
        const light = mix(vec3(0.38,0.54,0.75),vec3(1.9,1.06,0.53),vis.mul(forward.mul(0.72).add(0.28)));
        air.assign(mix(light,air,exp(depth.negate())));
      });
      return mix(air,this.skyAt(normalize(vec3(d.x,max(d.y,0.005),d.z))),smoothstep(12500,31000,L)); });
  }
}
