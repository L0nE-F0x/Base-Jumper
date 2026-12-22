// Small wind-polished fragments around the exit and on the two rocky lines.
// Sample the actual triangles. Keep all relief within the flyer's graze radius.
import * as T from 'three/webgpu';
import { Fn, vec3, vec4, attribute, normalWorld, positionWorld, texture, normalize } from 'three/tsl';
import { mulberry } from '../util.js';
import { START } from '../flight.js';

export function scree(env, ground, tex, lines) {
  const rnd = mulberry(725), group = new T.Group();
  const mat = new T.NodeMaterial();
  mat.side = T.DoubleSide;
  mat.fragmentNode = Fn(() => {
    const p = positionWorld, c = attribute('tint','vec3');
    const stone = texture(tex.slab,p.xz.add(p.y.mul(0.53)).mul(0.44));
    const n = normalize(normalWorld.add(vec3(stone.x.sub(0.5),0,stone.y.sub(0.5)).mul(0.65)));
    const light = env.diffuse(n,stone.w.mul(0.7).add(0.37),env.sun(p));
    return vec4(env.fog(c.mul(light).mul(stone.w.add(0.38)),p),1);
  })();
  const up = new T.Vector3(0,1,0), n = new T.Vector3(), q = new T.Quaternion();
  function patch(cx,cy,cz,exit) {
    const pos = [], tint = [], v = new T.Vector3();
    for (let i=0;i<(exit?115:20);i++) {
      const r = exit ? 8 : 35, x = cx+(rnd()-0.5)*r*2, z = cz+(rnd()-0.5)*r*2;
      const base = exit?cy:ground.height(x,z);
      if (Math.abs(base-cy)>(exit?1:65) || base<250) continue;
      const size = exit?0.03+0.16*rnd()**3:0.11+0.63*rnd()**2;
      for(let j=0;j<8;j++) {
        const d = size*(j===0?1:0.075+0.62*rnd()**2);
        const h = ground.closest(x+(rnd()-0.5)*size*10,base+0.35,z+(rnd()-0.5)*size*10,exit?1.7:5);
        if (!h || h.ny<0.47 || (exit && Math.hypot(h.x-cx,h.z-cz)<0.7)) continue;
        n.set(h.nx,h.ny,h.nz); q.setFromUnitVectors(up,n);
        const a = rnd()*6.28, L = 0.093+0.18*rnd(), deep = 0.25+0.42*rnd();
        const point = (u,y,w) => {
          const c = Math.cos(a), s = Math.sin(a);
          return v.set(u*c-w*s,y*deep,u*s+w*c).multiplyScalar(d).applyQuaternion(q).add(h).toArray();
        };
        const ring = [], cap = point(0.24,0.77,0.15), foot = point(0,-1,0);
        for (let k=0;k<6;k++) {
          const t = k*Math.PI/3 + rnd()*0.28;
          ring.push(point(Math.cos(t),rnd()*0.42-0.20,Math.sin(t)*0.66));
        }
        for(let k=0;k<6;k++) {
          const b=ring[k], e=ring[(k+1)%6];
          pos.push(...cap,...e,...b,...foot,...b,...e);
          for(const f of [1.1,0.64,0.64,0.14,0.64,0.64]) tint.push(f*L,f*L*0.95,f*L*0.89);
        }
      }
    }
    if (!pos.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('tint',new T.Float32BufferAttribute(tint,3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const mesh = new T.Mesh(g,mat);
    group.add(mesh);
  }
  patch(START.x+3,START.y,START.z+1,true);
  for (const {path} of lines.slice(1,3)) {
    for (let s=180;s<path.len;s+=50) patch(...path.at(s),false);
  }
  return group;
}

// Ravens ride a pair of rising thermals above the lip and out over the valley.
export function ravens(env) {
  const flock = new T.Group(), m = new T.NodeMaterial();
  m.side = T.DoubleSide;
  m.fragmentNode = Fn(()=> vec4(env.fog(vec3(0.012,0.016,0.022),positionWorld),1))();
  const birds=[];
  for(let i=0;i<9;i++) {
    const bird = new T.Group(), wings=[];
    const body = new T.Mesh(new T.SphereGeometry(1,9,5).scale(0.085,0.078,0.34),m);
    bird.add(body);
    for(const sign of [-1,1]) {
      const g = new T.BufferGeometry(), pos=[];
      const tri = (...points) => { for(const [x,y,z] of points) pos.push(x*sign,y,z); };
      const a=[0,0,-0.15], b=[0,0,0.13], c=[0.37,0.11,-0.15], d=[0.42,0.08,0.09];
      tri(a,b,c); tri(b,c,d);
      for(let k=0;k<6;k++) tri(c,d,[0.72-k*k*0.006,0.065,0.015+k*0.039]);
      tri([0,0,0.12],[0,0,0.4],[0.105,0,0.35]);
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      const wing = new T.Mesh(g,m); bird.add(wing); wings.push(wing);
    }
    flock.add(bird); birds.push({bird,wings});
  }
  flock.fly = () => {
    const t=env.time.value;
    birds.forEach(({bird,wings},i)=>{
      const near=i<3, r=near?23+i*4:70+i*3, a=t*10/r+i*(near?0.44:0.34);
      bird.position.set((near?768:275)+Math.sin(a)*r,(near?1326:428)+i*3+Math.sin(t*0.61+i)*3,(near?625:-700)+Math.cos(a)*r);
      bird.rotation.set(0.05*Math.sin(t),a-Math.PI/2,0.32,'YXZ');
      const beat = Math.max(0,Math.cos(1.1*t+i))**5 * Math.sin(18*t+i);
      wings[1].rotation.z=0.54*beat-0.12;
      wings[0].rotation.z=-wings[1].rotation.z;
    });
  };
  return flock;
}
