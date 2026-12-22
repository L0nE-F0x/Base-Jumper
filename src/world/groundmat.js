// The skin of the landscape: gneiss, turf, heather, scree, gravel, fields and snow, mixed by slope, height, water and noise.
import * as THREE from 'three/webgpu';
import { Fn, If, cross, float, vec2, vec3, vec4, texture, textureLevel, normalize, dot, max, min, mix, clamp, smoothstep, abs, pow, dFdx, dFdy, fract, floor, length, sin, reflect, cameraPosition, uniform, select } from 'three/tsl';
import { cells2, hash2 } from '../render/noise.js';
export function coverTexture(c) { const t = new THREE.DataTexture(c.data, c.n, c.n, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
export function groundMaterial(env, tex, cover, opts = {}) {
  const uClose = (opts.close = opts.close || uniform(1));
  const displace = (w, uv, d) => { const out = vec3(w).toVar(); If(d.lessThan(90).and(uClose.greaterThan(0.5)), () => { return; }); return out; };
  const fragment = ({ uv, pos, dist, net }) => Fn(() => {
    const p = pos.toVar(), nt = texture(net.nrm, uv).toVar(), N = normalize(nt.xyz.mul(255 / 127).sub(127.5 / 127)).toVar(), cv = texture(cover, uv).toVar(), sky = nt.w.toVar(), px = dFdx(p).toVar(), py = dFdy(p).toVar();
    const grab = (t, c, gx, gy) => texture(t, c).grad(gx, gy), top = (t, s, ox = 0) => grab(t, p.xz.div(s).add(ox), px.xz.div(s), py.xz.div(s)); // seen from above
    const slope = float(1).sub(N.y).toVar(), y = p.y, macro = top(tex.turf, 610).toVar(), m2 = top(tex.turf, 173, 0.37).toVar(), wob = macro.w.sub(0.5).add(m2.w.sub(0.5).mul(0.7)).toVar();
    const n = vec3(N).toVar(), alb = vec3(0.2).toVar(), wetness = float(0).toVar(), gloss = float(0).toVar();
    const rockW = smoothstep(0.13, 0.30, slope.add(wob.mul(0.16)).add(m2.z.sub(0.5).mul(0.10)).add(smoothstep(500, 1150, y).mul(0.035)).sub(smoothstep(260, 40, y).mul(0.05))).toVar(), rh = float(0.5).toVar(), G = normalize(cross(px, py)).toVar(); rockW.assign(max(rockW, smoothstep(0.46, 0.66, float(1).sub(abs(G.y))))); // a steep face is rock, whatever the smooth normal says
    { const e = smoothstep(75, 25, length(p.xz.sub(vec2(820, 700)))), q = top(tex.turf, 19, 0.11).w.mul(0.6).add(top(tex.turf, 5.1, 0.3).w.mul(0.4)); rockW.assign(max(rockW, smoothstep(760, 1120, y).mul(smoothstep(0.40, 0.54, q.add(e.mul(0.17)))))); } // the ice left the heights bare
    // --- rock: three sizes of the same broken stone, laid on from both sides
    const rockC = vec3(0).toVar(), rn = vec3(0).toVar();
    If(rockW.greaterThan(0.004), () => {
      const M = normalize(mix(G, N.mul(select(dot(G, N).lessThan(0), -1, 1)), smoothstep(0.35, 0.75, abs(dot(G, N))))).toVar(), w = pow(abs(M), vec3(4)).toVar(); /* in a fold the smooth normal points along the rock and would smear it */ w.divAssign(w.x.add(w.y).add(w.z)); const pl = [w.x.greaterThan(0.03), w.z.greaterThan(0.03), w.y.greaterThan(0.03)];
      const flat = smoothstep(0.80, 0.95, abs(M.y)).toVar(), put = (s, ox, k, kf = 0) => { const v = vec4(0).toVar(), t = float(0).toVar(), one = (on, wt, c, gx, gy, f) => If(on, () => { const q = texture(tex.rock, c.div(s).add(ox)).grad(gx.div(s), gy.div(s)).toVar(); v.addAssign(q.mul(wt)); t.addAssign(wt); rn.addAssign(f(q.xy.mul(2).sub(1)).mul(wt).mul(k)); }); one(pl[0], w.x, p.zy, px.zy, py.zy, (q) => vec3(0, q.y, q.x)); one(pl[1], w.z, p.xy.add(17), px.xy, py.xy, (q) => vec3(q.x, q.y, 0)); if (kf) If(pl[2], () => { const c = p.xz.add(5).div(s).add(ox), gx = px.xz.div(s), gy = py.xz.div(s), q = mix(texture(tex.rock, c).grad(gx, gy), texture(tex.slab, c.yx.mul(kf)).grad(gx.yx.mul(kf), gy.yx.mul(kf)).yxzw, flat).toVar(); v.addAssign(q.mul(w.y)); t.addAssign(w.y); rn.addAssign(vec3(q.x.mul(2).sub(1), 0, q.y.mul(2).sub(1)).mul(w.y).mul(k)); }); else one(pl[2], w.y, p.xz.add(5), px.xz, py.xz, (q) => vec3(q.x, 0, q.y)); return v.div(max(t, 0.01)); };
      const far = smoothstep(500, 2600, dist), g = put(233, 0.13, far.mul(0.6).add(0.7)).toVar(), m = put(37, 0.57, float(1.05), 1).toVar(), c = put(7.3, 0.71, smoothstep(520, 60, dist), 0.83).toVar(), f = vec4(0.5).toVar(); If(dist.lessThan(70), () => { f.assign(put(1.45, 0.2, smoothstep(70, 12, dist).mul(0.6), 0.7)); }); rh.assign(m.z.mul(0.5).add(c.z.mul(0.3)).add(g.z.mul(0.2)));
      const t = g.w.sub(0.5).mul(0.9).add(m.w.sub(0.5).mul(0.85)).add(c.w.sub(0.5).mul(0.75)).add(f.w.sub(0.5).mul(smoothstep(60, 12, dist)).mul(0.6)).add(0.5).toVar();
      const col = mix(vec3(0.075, 0.076, 0.082), vec3(0.235, 0.226, 0.212), smoothstep(0.05, 0.62, t)).toVar(); col.assign(mix(col, vec3(0.40, 0.385, 0.36), smoothstep(0.58, 1.02, t))); const rust = smoothstep(0.52, 0.80, g.w.mul(0.6).add(macro.w.mul(0.6))); col.assign(mix(col, col.mul(vec3(1.32, 1.0, 0.72)), rust.mul(0.75)));
      // water marks run straight down the wall
      const sx = select(w.x.greaterThan(w.z), p.z, p.x), st = grab(tex.turf, vec2(sx.div(47), y.div(900)), vec2(px.x.add(px.z).div(47), px.y.div(900)), vec2(py.x.add(py.z).div(47), py.y.div(900))).w, run = smoothstep(0.50, 0.80, st.add(cv.y.mul(0.30))).mul(smoothstep(0.30, 0.65, slope)).toVar(); col.mulAssign(mix(vec3(1), vec3(0.40, 0.41, 0.43), run.mul(0.85))); wetness.assign(run.mul(smoothstep(0.4, 0.7, cv.y.add(st.mul(0.3)))));
      // lichen and moss on whatever faces the sky a little
      const li = smoothstep(0.56, 0.74, m.w.mul(0.5).add(c.w.mul(0.5)).add(N.y.mul(0.24))).mul(smoothstep(1500, 300, y)); col.assign(mix(col, vec3(0.145, 0.155, 0.085), li.mul(0.55))); 
      // round patches of lichen on old flat rock, seen from close by
      If(dist.lessThan(60).and(flat.greaterThan(0.02)), () => { const nr = smoothstep(60, 22, dist).mul(flat).toVar(), q = p.xz.add(c.xy.mul(0.35)).toVar(), L = (sc, sd, th) => { const e = cells2(q.mul(sc).add(sd), vec2(1e4), sd, 0).toVar(), r = e.z.mul(0.30).add(0.06), on = smoothstep(th, th + 0.12, e.w.mul(0.5).add(0.5).add(m.w.sub(0.5))); return [smoothstep(r, r.mul(0.72), e.x.add(f.w.sub(0.5).mul(0.30))).mul(on).mul(nr), e.z, smoothstep(r.mul(0.45), r.mul(0.95), e.x)]; };
        const [a1, i1, e1] = L(1.5, 7, 0.42), [a2, i2, e2] = L(4.3, 11, 0.50); col.assign(mix(col, mix(vec3(0.045, 0.047, 0.045), vec3(0.30, 0.33, 0.25), smoothstep(0.35, 0.5, i1)).mul(e1.mul(0.5).add(0.75)), a1.mul(0.72))); col.assign(mix(col, mix(vec3(0.34, 0.37, 0.27), vec3(0.42, 0.25, 0.05), smoothstep(0.80, 0.86, i2)).mul(e2.mul(0.4).add(0.8)), a2.mul(0.7))); });
      // Oblique bedding planes cut across the vertical drainage. Break the
      // bands into differently weathered faces, reserving white for quartz.
      const face = smoothstep(0.1,0.6,slope), q = vec2(
        p.x.add(p.z.mul(0.69)).div(67),
        y.add(p.x.mul(0.32)).sub(p.z.mul(0.13)).div(12)
      ).toVar();
      const bedGrad = d => vec2(d.x.add(d.z.mul(0.69)).div(67),d.y.add(d.x.mul(0.32)).sub(d.z.mul(0.13)).div(12));
      const beds = grab(tex.slab,q.add(g.xy.mul(0.038)),bedGrad(px),bedGrad(py)).toVar();
      const seam = smoothstep(0.48,0.22,beds.w).mul(face);
      const quartz = smoothstep(0.67,0.89,beds.w).mul(smoothstep(0.46,0.69,m.z)).mul(face);
      col.mulAssign(mix(vec3(1),vec3(0.34,0.38,0.43),seam));
      col.addAssign(vec3(0.2,0.19,0.17).mul(quartz));
      rn.addAssign(vec3(beds.x.sub(0.5),beds.y.sub(0.5),beds.x.sub(0.5)).mul(0.53).mul(face));
      wetness.assign(max(wetness,run.mul(0.26).mul(seam.add(0.26))));
      rockC.assign(col);
    });
    // --- ground
    const groundC = vec3(0).toVar(), gn = vec3(0).toVar(), gh = float(0.5).toVar();
    If(rockW.lessThan(0.996), () => {
      const a = top(tex.turf, 2.3).toVar(), b = top(tex.turf, 13.7, 0.21).toVar(), c = top(tex.turf, 61, 0.63).toVar(), nr = smoothstep(130, 15, dist).toVar(), md = smoothstep(900, 90, dist).toVar(); const t = a.w.sub(0.5).mul(nr.mul(0.9)).add(b.w.sub(0.5).mul(md.mul(0.5).add(0.5))).add(c.w.sub(0.5).mul(0.9)).toVar(); gh.assign(b.z.mul(0.6).add(a.z.mul(0.4)));
      const alp = smoothstep(430, 900, y.add(wob.mul(260))).toVar(), low = mix(vec3(0.052, 0.088, 0.022), vec3(0.150, 0.175, 0.052), smoothstep(-0.42, 0.42, t.add(wob.mul(0.5)))), hi = mix(vec3(0.075, 0.078, 0.034), vec3(0.205, 0.180, 0.088), smoothstep(-0.4, 0.42, t)).toVar(); hi.assign(mix(hi, vec3(0.135, 0.066, 0.040), smoothstep(0.53, 0.74, m2.w.mul(0.5).add(c.w.mul(0.5))).mul(0.6))); const g = mix(low, hi, alp).toVar();
      // hay meadows and pasture on the valley floor
      const field = smoothstep(0.35, 0.65, cv.z).toVar(); If(field.greaterThan(0.01), () => { const fc = cells2(p.xz.div(vec2(118, 86)).add(wob.mul(0.14)), vec2(1e4), 77, 0).toVar(), ang = fc.z.mul(6.28), rows = sin(p.x.mul(ang.cos()).add(p.z.mul(ang.sin())).mul(1.15)).mul(smoothstep(420, 80, dist)).mul(0.07); const kind = fract(fc.z.mul(7.3)); const col = mix(vec3(0.098, 0.146, 0.036), mix(vec3(0.205, 0.195, 0.070), vec3(0.082, 0.124, 0.038), smoothstep(0.45, 0.62, kind)), smoothstep(0.28, 0.44, kind)).toVar(); col.mulAssign(t.mul(0.55).add(1).add(rows)); const hedge = smoothstep(0.065, 0.02, fc.y); g.assign(mix(g, mix(col, vec3(0.05, 0.08, 0.024), hedge.mul(0.8)), field)); });
      // under the trees
      const wood = cv.x.toVar(); g.assign(mix(g, vec3(0.030, 0.046, 0.015).mul(c.z.mul(1.2).add(b.z.mul(0.9))), wood.mul(0.92))); gn.assign(vec3(a.x.sub(0.5).mul(nr).add(b.x.sub(0.5).mul(md.mul(0.6).add(0.3))).add(c.x.sub(0.5).mul(wood.mul(1.6).add(0.45))), 0, a.y.sub(0.5).mul(nr).add(b.y.sub(0.5).mul(md.mul(0.6).add(0.3))).add(c.y.sub(0.5).mul(wood.mul(1.6).add(0.45)))).mul(1.15));
      // scree below the walls, bare stones high up, gravel by the water
      const sa = top(tex.stone, 5.3, 0.4).toVar(), sb = top(tex.stone, 31, 0.8).toVar(), scr = smoothstep(0.075, 0.17, slope.add(wob.mul(0.08))).mul(smoothstep(0.75, 0.2, wood)).mul(0.62).add(smoothstep(760, 1230, y).mul(0.60)).add(cv.w.mul(0.95).mul(float(1).sub(field))).toVar(); const sw = smoothstep(0.40, 0.58, scr.add(sb.z.sub(0.5).mul(0.75)).add(b.w.sub(0.5).mul(0.35)).add(wob.mul(0.25))).toVar(); If(sw.greaterThan(0.01), () => { const st = sa.w.mul(0.5).add(sb.w.mul(0.5)), sc = mix(vec3(0.095, 0.094, 0.094), vec3(0.34, 0.325, 0.30), st).mul(sb.z.mul(0.7).add(0.62)).toVar(); sc.assign(mix(sc, vec3(0.285, 0.265, 0.215).mul(sa.w.mul(0.8).add(0.6)), cv.w.mul(smoothstep(110, 60, y)))); g.assign(mix(g, sc, sw)); gn.assign(mix(gn, vec3(sa.x.sub(0.5).mul(nr.mul(1.2)).add(sb.x.sub(0.5).mul(1.1)), 0, sa.y.sub(0.5).mul(nr.mul(1.2)).add(sb.y.sub(0.5).mul(1.1))), sw)); gh.assign(mix(gh, sb.z, sw)); }); const heather = smoothstep(0.52,0.8,b.w.mul(0.55).add(c.w.mul(0.45))).mul(smoothstep(300,760,y)).mul(sw.oneMinus());
      groundC.assign(mix(g.mul(vec3(0.92,0.87,1.12)),vec3(0.16,0.064,0.04),heather.mul(0.8)));
    });
    const rw = smoothstep(0.34, 0.66, rockW.add(rh.sub(gh).mul(0.55).mul(rockW.mul(4).mul(float(1).sub(rockW))))).toVar(); alb.assign(mix(groundC, rockC, rw)); n.assign(normalize(N.add(mix(gn, rn.mul(0.85), rw))));
    // --- snow: high, on the shady side, in hollows
    const north = dot(N.xz, vec2(0.67, -0.74)).mul(0.5), sl = y.add(wob.mul(330)).add(north.mul(330)).add(cv.y.mul(150)).add(gh.sub(0.5).mul(40)), snow = smoothstep(1130, 1260, sl.sub(smoothstep(0.10, 0.42, slope).mul(520)).sub(rh.sub(0.5).mul(rw).mul(260)).sub(smoothstep(260, 120, length(p.xz.sub(vec2(820, 700)))).mul(420))).toVar(); alb.assign(mix(alb, vec3(0.80, 0.83, 0.88), snow)); n.assign(normalize(mix(n, normalize(N.add(gn.mul(0.35))), snow)));
    // wet shore line
    const shore = smoothstep(1.1, 0.25, y).toVar(); alb.mulAssign(mix(1, 0.42, shore)); alb.assign(mix(alb, vec3(0.045, 0.040, 0.018), smoothstep(0.55, 0.2, y).mul(smoothstep(-0.7, -0.1, y)).mul(rw.mul(0.6).add(0.3)))); alb.mulAssign(float(1).sub(wetness.mul(0.35)));
    // --- light
    const s = env.sun(p).toVar(), cav = mix(gh, rh, rw).sub(0.5).mul(1.35).add(0.92).clamp(0.36, 1.21), c = env.diffuse(n, sky.mul(cav), s.mul(smoothstep(-0.12, 0.10, dot(N, env.sunDir)))).mul(alb).toVar();
    const v = normalize(cameraPosition.sub(p)).toVar(); c.addAssign(env.softSky(reflect(v.negate(), n)).mul(pow(float(1).sub(max(dot(n, v), 0)), 5).mul(0.35).add(0.015)).mul(wetness.mul(1.6).add(shore.mul(0.9)).add(snow.mul(0.12))).mul(sky)); c.addAssign(env.sunCol.mul(s).mul(pow(max(dot(n, normalize(v.add(env.sunDir))), 0), 48)).mul(wetness.mul(0.30).add(snow.mul(0.05)).add(rw.mul(0.02))));
    // Cool reflected light catches exposed edges even in the shaded gorge.
    const fres = pow(clamp(dot(n,v).oneMinus(),0,1),4);
    c.addAssign(vec3(0.045,0.063,0.081).mul(sky).mul(rw).mul(cav).mul(fres));
    const foot = length(p.sub(env.shPos).mul(vec3(1,0.45,1)));
    c.mulAssign(smoothstep(0.38,1.1,foot).mul(0.43).add(0.57));
    c.assign(opts.plain ? c : env.fog(c, p)); return vec4(c, 1);
  })();
  return { fragment, displace: null };
}
