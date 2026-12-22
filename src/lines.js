// The ways down the mountain, and how they are shown: a thin run of wind in the air, no gates and no rings.
import * as T from 'three/webgpu'; import { Fn, vec2, vec3, vec4, float, attribute, varying, uniform, cameraPosition, normalize, cross, length, max, min, mix, smoothstep, fract, abs, exp, positionWorld, sin, pow } from 'three/tsl';
import DATA from './lines-data.js'; import { Path } from './pilot.js';
const pts = (k) => { const d = DATA[k], o = []; for (let i = 0; i < d.length; i += 3) o.push([d[i], d[i + 1], d[i + 2]]); return o; };
export const LINES = [
  { id: 'fjord', name: 'Fjordlinja', word: 'Easy', grade: 1, text: 'Skim the ridge, then turn out over the river to the boathouse.', path: new Path(pts('fjord')), land: 'naustet', worth: 1500, stars: [1900, 3000, 4000] },
  { id: 'ridge', name: 'Eggen', word: 'Fast', grade: 2, text: 'Drop onto the ridge and follow its edge all the way to the fjord.', path: new Path(pts('ridge')), land: 'naustet', worth: 2500, stars: [4500, 8000, 12000] },
  { id: 'gorge', name: 'Juvet', word: 'Hard', grade: 3, text: 'Thread the gorge. Open as you clear the waterfall.', path: new Path(pts('gorge')), land: 'setra', worth: 4000, stars: [6000, 11000, 16000] },
  { id: 'free', name: 'Fri flukt', word: 'Free', grade: 0, text: 'No line. Go where you like and land where you can.', path: null, land: null, worth: 0, stars: [2500, 5000, 9000] }];
export const HEAD = (l) => { if (!l.path) return [-0.906, -0.423]; const a = l.path.at(0), b = l.path.at(70), x = b[0] - a[0], z = b[2] - a[2], d = Math.hypot(x, z); return [x / d, z / d]; };
export class Wind { // the ribbons
  constructor(env) {
    this.group = new T.Group(); this.s = uniform(0); this.show = uniform(0); this.all = uniform(1); this.px = uniform(0.0012); this.meshes = {};
    const mat = (ghost) => { const m = new T.NodeMaterial(); m.name = 'line'; m.transparent = true; m.depthWrite = false; m.depthTest = !ghost; m.side = T.DoubleSide; const P = attribute('position', 'vec3'), dir = attribute('dir', 'vec3'), a = attribute('info', 'vec2'), va = varying(vec2(), 'v_li'); m.positionNode = Fn(() => { va.assign(a); const v = cameraPosition.sub(P), side = normalize(cross(dir, v)); const L = length(v), w = max(float(0.10), L.mul(this.px).mul(1.3)).mul(mix(1, 1.35, this.all)); return P.add(side.mul(a.y).mul(w)); })();
      m.fragmentNode = Fn(() => { const s = va.x, v = abs(va.y), L = length(cameraPosition.sub(positionWorld)); const f = fract(s.div(48).sub(env.time.mul(1.15))), comet = smoothstep(0.0, 0.72, f).mul(smoothstep(1.0, 0.94, f)); const ahead = s.sub(this.s), win = smoothstep(18, 60, ahead).mul(smoothstep(520, 260, ahead)), a = mix(win, float(1), this.all); const near = smoothstep(14, 60, L), core = max(0,float(1).sub(v.mul(v))); const al = core.mul(comet.mul(0.74).add(0.26)).mul(a).mul(near).mul(this.show).mul(exp(L.div(-5200))).mul(ghost ? mix(0.14,0.39,this.all) : 0.9); return vec4(mix(vec3(1.55,0.53,0.14),vec3(2.8,2.36,1.5),comet), al); })(); return m; };
    const solid = mat(false), ghost = mat(true); this.mats = [solid, ghost];
    for (const l of LINES) { if (!l.path) continue; const n = Math.floor(l.path.len / 8), p = new Float32Array((n + 1) * 6), d = new Float32Array((n + 1) * 6), q = new Float32Array((n + 1) * 4), ix = []; for (let i = 0; i <= n; i++) { const s = (i / n) * l.path.len, a = l.path.at(s), b = l.path.at(s + 9), c = l.path.at(s - 9), t = [b[0] - c[0], b[1] - c[1], b[2] - c[2]], L = Math.hypot(...t); for (let k = 0; k < 2; k++) { const o = (i * 2 + k) * 3; p.set(a, o); d.set(t.map((v) => v / L), o); q[(i * 2 + k) * 2] = s; q[(i * 2 + k) * 2 + 1] = k * 2 - 1; } if (i < n) { const e = i * 2; ix.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('dir', new T.BufferAttribute(d, 3)); g.setAttribute('info', new T.BufferAttribute(q, 2)); g.setIndex(ix); const o = new T.Group(); for (const m of [ghost, solid]) { const e = new T.Mesh(g, m); e.frustumCulled = false; e.renderOrder = m === ghost ? 43 : 44; o.add(e); } o.visible = false; this.meshes[l.id] = o; this.group.add(o); }
  }
  pick(id) { for (const k in this.meshes) this.meshes[k].visible = k === id; }
}
// dust, seeds and ice in the air: nothing to see at rest, streaks at speed
export class Motes {
  constructor(env, n = 420) { const B = 34, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); const o = new Float32Array(n * 4); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < n; i++) o.set([r() * B, r() * B, r() * B, r()], i * 4); g.setAttribute('seed', new T.InstancedBufferAttribute(o, 4)); g.instanceCount = n; this.vel = uniform(new T.Vector3()); this.amt = uniform(0); const m = new T.NodeMaterial(); m.name = 'motes'; m.transparent = true; m.depthWrite = false; m.side = T.DoubleSide; const q = attribute('seed', 'vec4'), P = attribute('position', 'vec3'), vf = varying(vec3(), 'v_mo');
    m.positionNode = Fn(() => { const c = fract(q.xyz.sub(cameraPosition).div(B)).mul(B).sub(B / 2).toVar(), w = cameraPosition.add(c).toVar(); const L = length(c), tail = this.vel.mul(0.020), d = normalize(this.vel.add(vec3(0, 1e-4, 0))), side = normalize(cross(d, c)); vf.assign(vec3(P.x, smoothstep(B / 2, 8, L).mul(smoothstep(1.2, 3.6, L)), q.w)); return w.add(tail.mul(P.y.sub(0.5))).add(side.mul(P.x).mul(max(0.004, L.mul(0.00075)))); })();
    m.fragmentNode = Fn(() => vec4(vec3(1.5, 1.45, 1.35), max(0,float(1).sub(vf.x.mul(vf.x))).mul(vf.y).mul(this.amt).mul(vf.z.mul(0.7).add(0.3))))(); this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 46; }
}

// Thin condensation curls peeling off the gloves when the wing is loaded.
// Evaluate in world space so roll, bank and the two arms can move independently.
export class Vortices {
  constructor(env) {
    const g = new T.BufferGeometry(), pos = [], index = [], steps=30;
    for(const side of [-1,1]) {
      for(let i=0;i<=steps;i++){
        const a=pos.length/3;
        for(const across of [-1,1]) pos.push(across,i/steps,side);
        if(i<steps) index.push(a,a+1,a+2,a+1,a+3,a+2);
      }
    }
    g.setAttribute('position', new T.Float32BufferAttribute(pos,3)); g.setIndex(index);
    const vector = ()=>uniform(new T.Vector3());
    const left=this.left=vector(), right=this.right=vector(), axis=this.axis=vector();
    const strength=this.strength=uniform(0);
    const m = new T.NodeMaterial(), info=attribute('position','vec3'), v=varying(vec2(),'wake');
    m.transparent=true; m.depthWrite=false; m.side=T.DoubleSide;
    m.positionNode=Fn(()=>{
      const age=info.y, sign=info.z;
      const start=mix(left,right,sign.mul(0.5).add(0.5));
      const span=normalize(right.sub(left)), lift=normalize(cross(axis,span));
      const phase=age.mul(9).sub(env.time.mul(27)).add(sign);
      const center=start.sub(axis.mul(age.mul(4.1)))
        .add(span.mul(sign).mul(age).mul(sin(phase).mul(0.038).add(0.14)))
        .add(lift.mul(age).mul(sin(phase.add(1.57)).mul(0.051).sub(0.21)));
      v.assign(info.xy);
      return center.add(normalize(cross(axis,cameraPosition.sub(center))).mul(info.x).mul(age.mul(0.046).add(0.009)));
    })();
    m.fragmentNode=Fn(()=>{
      const fade=smoothstep(0,0.07,v.y).mul(smoothstep(0.97,0.14,v.y));
      return vec4(vec3(1.05,1.12,1.22),max(0,float(1).sub(v.x.mul(v.x))).mul(fade).mul(strength));
    })();
    this.mesh = new T.Mesh(g,m); this.mesh.frustumCulled=false; this.mesh.renderOrder=45;
  }
  update(g,amount) {
    this.mesh.visible = amount>0.005 && !g.chase.first;
    if(!this.mesh.visible) return;
    this.strength.value = amount;
    const B=g.body;
    this.left.value.copy(B.gl[0].position).applyQuaternion(B.root.quaternion).add(g.p);
    this.right.value.copy(B.gl[1].position).applyQuaternion(B.root.quaternion).add(g.p);
    this.axis.value.fromArray(g.f.v).normalize();
  }
}
