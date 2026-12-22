// Fitted webbing, stitched flaps, boot tread and helmet fasteners. Batch all
// details on the same rigid bone so each part costs just one draw.
import * as T from 'three/webgpu';


const ink = [0.011,0.015,0.021], navy = [0.03,0.045,0.068], silver = [0.38,0.4,0.41];
const stripe = [0.97,0.23,0.017], bone = [0.83,0.81,0.71];
export function fitKit(pilot, box, painted, material) {
  let pieces = [];
  function add(g, col, x,y,z, angle=0) {
    g.rotateZ(angle).translate(x,y,z);
    pieces.push(painted(g,col,material).geometry);
  }
  const tab = (w,h,d,col,...args) => add(box(w,h,d,Math.min(0.012,w/3,h/3,d/3),3),col,...args);
  function cord(points, r, col) {
    const line = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(new T.TubeGeometry(line,points.length*3,r,6),col,0,0,0);
  }
  function bind(parent) {
    const batch = new T.BufferGeometry(), index=[];
    let offset=0;
    for (const piece of pieces) {
      for (const i of piece.index.array) index.push(i+offset);
      offset+=piece.attributes.position.count;
    }
    for (const name of ['position','normal','uv','color']) {
      const width = pieces[0].attributes[name].itemSize;
      const data = new Float32Array(offset*width);
      let start=0;
      for (const piece of pieces) {
        data.set(piece.attributes[name].array,start);
        start+=piece.attributes[name].array.length;
      }
      batch.setAttribute(name,new T.BufferAttribute(data,width));
    }
    batch.setIndex(index);
    const m = new T.Mesh(batch,material);
    parent.add(m);
    pieces=[];
  }

  for (const s of [-1,1]) {
    const plug=(r,x,c)=>add(new T.CylinderGeometry(r,r,0.007,16).rotateZ(Math.PI/2),c,x*s,-0.005,-0.025);
    plug(0.032,0.134,ink); plug(0.022,0.138,silver); plug(0.014,0.142,navy); plug(0.006,0.146,stripe);
    for (let i=0;i<3;i++) tab(0.014,0.038,0.014,ink,s*(0.046+i*0.019),0.018,0.147-i*0.011,-s*0.35);
    cord([[s*0.13,-0.02,-0.035],[s*0.13,-0.033,0.038],[s*0.09,-0.05,0.107],[0,-0.053,0.146]],0.008,ink);
  }
  tab(0.057,0.026,0.046,ink,0,0.14,-0.027);
  tab(0.054,0.044,0.036,navy,0,0.166,-0.033);
  tab(0.025,0.026,0.012,ink,0.01,0.167,-0.056);
  tab(0.011,0.01,0.006,stripe,-0.012,0.173,-0.013);
  bind(pilot.helmet);

  for (const s of [-1,1]) {
    const x=s*0.119;
    cord([[x,-0.207,0.027],[x,-0.14,0.049],[x,0.152,0.049],[x*0.86,0.207,0.023],[x*0.65,0.206,-0.06]],0.009,ink);
    cord([[x*0.80,-0.15,0.068],[x*0.80,0.085,0.066],[x*0.63,0.18,0.05]],0.004,stripe);
    cord([[x*0.9,0.16,0],[x*0.9,0.226,-0.09],[x*1.02,0.202,-0.21],[x*0.91,0.08,-0.26],[s*0.143,-0.21,-0.18]],0.022,ink);
    tab(0.045,0.245,0.025,ink,s*0.154,-0.118,-0.101,-s*0.14);
    tab(0.051,0.044,0.032,silver,s*0.149,-0.16,-0.103);
    tab(0.055,0.02,0.034,navy,s*0.149,-0.16,-0.103);
    tab(0.043,0.163,0.023,navy,s*0.047,0.108,0.059,-s*0.43);
    tab(0.014,0.128,0.012,bone,s*0.034,0.117,0.072,-s*0.43);
    tab(0.122,0.016,0.013,ink,s*0.051,-0.027,0.076,s*0.5);
    tab(0.12,0.012,0.015,stripe,s*0.051,-0.046,0.077,s*0.5);
    tab(0.045,0.067,0.017,ink,s*0.082,-0.133,0.062);
  }
  tab(0.31,0.049,0.181,ink,0,-0.204,-0.145);
  tab(0.158,0.058,0.025,navy,0,-0.178,0.048);
  tab(0.095,0.062,0.01,[0.63,0.021,0.008],0,-0.112,0.073);
  for(const [w,d,z,col] of [[0.018,0.017,0.08,bone],[0.009,0.009,0.084,ink]]){
    tab(w,0.062,0.003,col,-0.011,-0.112,z);
    tab(0.095,d,0.003,col,0,-0.112,z);
  }
  bind(pilot.rig);
  for (let i=0;i<2;i++) {
    const s=i?1:-1;
    tab(0.087,0.042,0.062,navy,0,-0.037,0);
    tab(0.088,0.01,0.063,stripe,0,-0.024,0);
    add(new T.SphereGeometry(1,8,6).scale(0.021,0.04,0.022),ink,-s*0.04,0.012,-0.022,s*0.38);
    bind(pilot.gl[i]);
    for(let j=0;j<8;j++) tab(j<5?0.089:0.078,0.014,0.016,navy,0,-0.061,-0.16+j*0.032);
    tab(0.094,0.05,0.036,ink,0,-0.004,0.069);
    tab(0.078,0.012,0.04,bone,0,-0.002,0.071);
    bind(pilot.sh[i]);
  }
}
