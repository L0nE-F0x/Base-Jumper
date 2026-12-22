// A frozen, orbitable view. Keep the live chase camera and simulation intact.
import * as T from 'three/webgpu';
import { clamp } from './util.js';

export class Photo {
  constructor(game, draw) {
    this.game=game;
    this.draw=draw;
    this.active=false;
    this.bar=document.createElement('aside');
    this.bar.id='photo';
    this.bar.dataset.ui='1';
    this.bar.innerHTML='<b>Photo mode</b><span>Drag to orbit &nbsp; · &nbsp; Scroll to zoom</span><button data-a="capture">Save PNG</button><button data-a="photo">Back</button>';
    // A pinch can suppress the following synthetic click. Handle a touch
    // release directly and discard only its matching compatibility click.
    let lastTouch = -Infinity;
    this.bar.addEventListener('pointerup', e => {
      const button = e.target.closest('button');
      if (!button || e.pointerType !== 'touch' || !button.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
      lastTouch = performance.now();
      game.ui.on(button.dataset.a, 'button');
    });
    this.bar.addEventListener('click', e => {
      if (e.detail && performance.now() - lastTouch < 500) e.stopPropagation();
    });
    game.ui.root.append(this.bar);
  }
  enter() {
    const {cam,input,body,wind,wake,motes,post,p,wing,ui}=this.game;
    this.active=true;
    this.old=cam.clone();
    this.speed=post.speed.value;
    post.speed.value=0;
    this.hidden=[wind.group,motes.mesh,wake.mesh];
    this.visibility=this.hidden.map(o=>o.visible);
    for(const o of this.hidden) o.visible=false;
    this.helmet=body.helmet.visible;
    body.helmet.visible=true;
    this.focus=p.clone();
    const canopy=wing.group.visible && this.game.state==='air';
    if(canopy) this.focus.y+=2.3;
    const offset=cam.position.clone().sub(this.focus);
    if(offset.length()<1.5) cam.getWorldDirection(offset).multiplyScalar(-4);
    this.orbit=new T.Spherical().setFromVector3(offset);
    this.orbit.radius=canopy?14:clamp(this.orbit.radius,3.4,8);
    this.fov=canopy?49:42;
    this.bar.querySelector('span').textContent=input.device==='touch'?'Drag to orbit · Pinch to zoom':input.device==='pad'?'Stick to orbit · Triggers to zoom · B to return':'Drag to orbit · Scroll to zoom · H to hide';
    ui.root.classList.add('photo');
    input.wheel=input.lookX=input.lookY=0;
    this.update(0);
  }
  update(dt) {
    const {cam,input:i,ground}=this.game, s=this.orbit;
    const axis=n=>Math.abs(i.pad?.axes[n])>0.14?i.pad.axes[n]:0;
    const turn=i.h('KeyD','ArrowRight')-i.h('KeyA','ArrowLeft')+axis(0);
    const tilt=i.h('KeyS','ArrowDown')-i.h('KeyW','ArrowUp')+axis(1);
    const zoom=i.h('Minus')-i.h('Equal')+(i.pad?.buttons[6]?.value||0)-(i.pad?.buttons[7]?.value||0);
    s.theta-=i.lookX+turn*dt*1.6;
    s.phi=clamp(s.phi-i.lookY-tilt*dt,0.12,2.76);
    this.fov=clamp(this.fov+3*i.wheel+40*zoom*dt,17,86);
    i.wheel=i.lookX=i.lookY=0;
    const eye=cam.position.setFromSpherical(s).add(this.focus);
    // Stop the orbit arm at the first rock. Use the real surface at the
    // cliff lip, where the coarse grid can sit metres above the jumper.
    const dir=new T.Vector3().subVectors(eye,this.focus).normalize();
    for(let t=1.1;t<s.radius+0.45;t+=0.45) {
      eye.copy(this.focus).addScaledVector(dir,Math.min(s.radius,t));
      if(ground.closest(eye.x,eye.y,eye.z,0.38)) {
        eye.addScaledVector(dir,-0.45);
        break;
      }
    }
    eye.y=Math.max(0.35,eye.y);
    cam.lookAt(this.focus);
    cam.fov=Math.min(120,Math.atan(Math.tan(this.fov*Math.PI/360)*clamp(.9/cam.aspect,1,2))*360/Math.PI); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  capture() {
    this.draw();
    // WebGPU swaps the canvas texture after the frame. Read it synchronously.
    const link=document.createElement('a');
    link.download='Base Jumper - '+this.game.line.name+'.png';
    link.href=document.getElementById('view').toDataURL('image/png');
    link.click();
  }
  exit() {
    const {cam,ui,body,input,post}=this.game;
    this.active=false;
    this.hidden.forEach((o,i)=>o.visible=this.visibility[i]);
    body.helmet.visible=this.helmet; post.speed.value=this.speed;
    cam.position.copy(this.old.position); cam.quaternion.copy(this.old.quaternion);
    cam.fov=this.old.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    ui.root.classList.remove('photo','hideBar');
    input.release(); input.lookX=input.lookY=0;
  }
}
