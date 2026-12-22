// Touch flight uses independent pointer IDs. A second thumb can open the
// canopy or hold the flare while the first keeps steering.
import { clamp } from './util.js';

const button = (action, label, path) =>
  `<button class="${action}" data-a="${action}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg></button>`;

export class Touch {
  constructor(input, game, photo) {
    this.input = input;
    this.game = game;
    this.photo = photo;
    const controls = this.controls = document.createElement('div');
    controls.id = 'hands';
    controls.innerHTML = `
      <div class="tools">
        ${button('view','Switch camera','<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>')}
        ${button('pause','Pause','<path d="M8 5v14M16 5v14" stroke-width="4"/>')}
      </div>
      <div id="thumb" aria-hidden="true"><div class="ring">
        <span class="up">Dive</span><span class="down">Pull up</span><i></i>
      </div></div>
      <button id="chute" aria-label="Open parachute" data-ui="1">
        <svg viewBox="0 0 36 30" aria-hidden="true"><path d="M2 14C3-2 33-2 34 14Q30 10 26 14Q18 10 10 14Q6 10 2 14ZM2 14L18 28L34 14M10 14L18 28L26 14M10 14Q10 4 18 2Q26 4 26 14"/></svg>
        <span>Open</span>
      </button>`;
    game.ui.el.hud.append(controls);
    this.thumb = controls.querySelector('#thumb');
    this.ring = this.thumb.firstElementChild;
    this.knob = this.ring.querySelector('i');
    this.chute = controls.querySelector('#chute');
    this.fingers = new Map();
    this.reset();
    addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.move(e));
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      addEventListener(type, e => this.end(e.pointerId));
    }
    // A rotation invalidates all previous touch coordinates.
    matchMedia('(orientation: portrait)').addEventListener('change', () => this.reset());
  }

  reset() {
    this.x = this.y = 0;
    this.fingers.clear();
    this.steer = this.action = null;
    this.ring.style.transform = this.knob.style.transform = '';
    this.thumb.classList.remove('held');
    this.chute.classList.remove('held');
    this.input.drag = false;
  }

  down(e) {
    if (e.pointerType === 'mouse') return;
    const {game, input, photo} = this;
    const id = e.pointerId, x = e.clientX, y = e.clientY;
    const button = e.target.closest('button');
    if (button === this.chute && game.state === 'air' && !game.paused) {
      if (this.action !== null || (game.f.mode === 'fly' && (game.st <= 1.6 || game.f.open))) return;
      this.action = id;
      this.chute.classList.add('held');
      if (game.f.mode !== 'canopy') input.on('act', 'touch');
    } else if (button || e.target.closest('[data-ui]') || (game.paused && !photo.active)) {
      return;
    } else if (photo.active || ['edge','down'].includes(game.state) ||
               (game.state === 'air' && game.f.mode === 'canopy' && x > innerWidth * .56)) {
      this.fingers.set(id, {x, y});
      input.drag = true;
    } else if (game.state === 'air' && this.steer === null) {
      // Centre on the thumb, even when the player starts beside the ring.
      this.steer = id;
      this.start = {x, y};
      const rect = this.thumb.getBoundingClientRect();
      this.radius = rect.width * .44;
      this.thumb.classList.add('held');
      this.ring.style.transform = `translate(${x-rect.left-rect.width/2}px,${y-rect.top-rect.height/2}px)`;
    } else return;
    e.preventDefault();
    e.target.setPointerCapture(e.pointerId);
  }

  move(e) {
    if (e.pointerId === this.steer) {
      const dx = e.clientX-this.start.x, dy = e.clientY-this.start.y;
      const r = Math.hypot(dx,dy);
      const gain = clamp((r/this.radius - .08)/.92,0,1) / Math.max(1,r);
      this.x = dx * gain;
      this.y = dy * gain;
      this.knob.style.transform = `translate(${this.radius*this.x}px,${this.radius*this.y}px)`;
      return;
    }
    const finger = this.fingers.get(e.pointerId);
    if (!finger) return;
    const input = this.input;
    if (this.photo.active && this.fingers.size === 2) {
      const other = [...this.fingers.values()].find(p => p !== finger);
      const distance = p => Math.hypot(p.x-other.x,p.y-other.y);
      input.wheel += (distance(finger)-distance({x:e.clientX,y:e.clientY}))*.055;
    } else {
      input.lookX += (e.clientX-finger.x)*.006;
      input.lookY += (e.clientY-finger.y)*.006;
    }
    finger.x = e.clientX;
    finger.y = e.clientY;
  }

  end(id) {
    if (id === this.steer) {
      this.steer = null;
      this.x = this.y = 0;
      this.thumb.classList.remove('held');
      this.ring.style.transform = this.knob.style.transform = '';
    }
    if (id === this.action) {
      this.action = null;
      this.chute.classList.remove('held');
    }
    if (this.fingers.delete(id)) this.input.drag = this.fingers.size > 0;
  }

  mode(state) {
    const canopy = state === 'canopy';
    // A held deployment tap must never become a sustained brake.
    if (canopy) this.end(this.action);
    else if (state !== 'air') this.reset();
    this.controls.classList.toggle('canopy',canopy);
    this.chute.lastElementChild.textContent = canopy ? 'Flare' : 'Open';
    this.chute.setAttribute('aria-label',canopy ? 'Hold to flare' : 'Open parachute');
    const reversed = this.game.set.invert;
    this.ring.querySelector('.up').textContent = reversed ? 'Pull up' : 'Dive';
    this.ring.querySelector('.down').textContent = reversed ? 'Dive' : 'Pull up';
  }
}
