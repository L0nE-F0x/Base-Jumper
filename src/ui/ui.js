// Everything written on top of the picture. Text changes only when its value changes.
import { wordmark, flag } from './wordmark.js';
import { clamp } from '../util.js'; import { LINES } from '../lines.js'; import { OPEN } from '../game.js'; import { LAND } from '../world/cover.js';
const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }, esc = (s) => String(s), num = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ' ');
const peak = (on) => `<svg viewBox="0 0 24 20" class="${on ? '' : 'off'}"><path d="M0 20 9 3l4 6 3-4 8 15z"/></svg>`, peaks = (n, of) => { let s = ''; for (let i = 0; i < of; i++) s += peak(i < n); return s; };
export const PLACE = { naustet: 'Naustet', elvesletta: 'Elvesletta', setra: 'Setra', holmen: 'Holmen' };
const NAMES = { touch: {act:['Tap'], pull:['Drag ↓'], turn:['Drag'], dive:['Drag ↑']}, keys: { act: ['Space'], ok: ['Space'], dive: ['W'], pull: ['S'], turn: ['A', 'D'], again: ['R'], pause: ['Esc'], lines: ['L'], look: ['Mouse'], brake: ['S'], pick: ['↑', '↓'], view: ['C'] }, mouse: { act: ['Click'], ok: ['Click'], dive: ['Mouse ↓'], pull: ['Mouse ↑'], turn: ['Mouse ← →'], again: ['R'], pause: ['Esc'], lines: ['L'], look: ['Mouse'], brake: ['S'], pick: ['↑', '↓'], view: ['C'], steer: ['A', 'D'], flare: ['Space'] }, pad: { act: ['A'], ok: ['A'], dive: ['Stick ↑'], pull: ['Stick ↓'], turn: ['Stick ← →'], again: ['Y'], pause: ['Start'], lines: ['X'], look: ['R stick'], brake: ['Triggers'], pick: ['↑', '↓'], view: ['LB'] } };
export class UI {
  constructor(set) {
    this.set = set; this.root = document.getElementById('ui'); this.dev = 'keys'; this.menuI = 0; this.cache = new Map(); this.hintsLeft = { dive: 1, pull: 1, turn: 1 }; this.flown = 0;
    this.root.append($(`<section id="title"><div class="mast"><p>${flag} Ravnafjellet &nbsp; / &nbsp; Norway <i></i> 1 320 m</p><h1 aria-label="Base Jumper">${wordmark}</h1></div><div class="keys"><button class="go" data-a="act"><kbd data-k="act"></kbd>Choose a line</button><button class="key" data-a="pause"><span data-k="pause"></span>Settings</button></div></section>`),
      $(`<section id="edge"><div id="lines"><div class="overline">Select your line</div>${LINES.map((l, i) => `<button class="line" data-l="${i}"><i>0${i+1}</i><b>${l.name}</b><span>${l.word}</span><span class="peaks">${l.grade ? peaks(l.grade, 3) : ''}</span><span class="best"></span></button>`).join('')}</div><p id="about"></p><div class="keys"><button class="go" data-a="act"><kbd data-k="act"></kbd>Jump</button><span class="key"><span data-k="pick"></span>Choose a line</span><button class="key" data-a="pause"><span data-k="pause"></span>Settings</button></div></section>`),
      $(`<section id="hud"><div id="route"><strong></strong><span></span><div><i></i></div><p></p></div><div id="speed" class="corner"><span class="num">0</span><small>km/h</small><i></i></div><div id="alt" class="corner"><span class="num">0</span><small>M to landing</small></div><div id="tape"><i></i><b></b></div><div id="prox"><span class="num x">×1</span><span class="num p">0</span><small></small></div><div id="open"><kbd data-k="act"></kbd><span class="r"></span></div><div id="hints" class="keys"></div><div id="stick"></div></section>`),
      $(`<section id="result"><div class="panel"><h2></h2><p class="why"></p><dl></dl><div class="sum"><span class="num"></span><span class="stars peaks"></span><span class="rec"></span></div><div class="keys"><button class="go" data-a="act"><kbd data-k="act"></kbd>Jump again</button><button class="key" data-a="lines"><span data-k="lines"></span>Choose a line</button></div></div></section>`),
      $(`<section id="pause" data-ui="1"><div class="left"><h2>Paused</h2><div class="menu"></div></div><div class="sets"></div><div class="how"></div><p class="note"></p></section>`), $('<div id="say"></div>'), $('<div id="fps"></div>'));
    this.el = {}; for (const id of ['load', 'title', 'edge', 'hud', 'result', 'pause', 'say', 'about', 'speed', 'alt', 'tape', 'prox', 'open', 'hints', 'stick', 'fps','route']) this.el[id] = document.getElementById(id); this.rows = [...this.root.querySelectorAll('.line')]; this.marks = LAND.map((l) => { const m = $(`<div class="mark"><span><b class="r">${PLACE[l.id]}</b><em class="r" style="font-style:normal"></em></span></div>`); this.root.insertBefore(m, this.el.hud); return { l, m, d: m.querySelector('em') }; }); const top = 600; this.top = top; const band = this.el.tape.firstChild; band.style.bottom = (OPEN.last / top) * 100 + '%'; band.style.height = ((OPEN.now - OPEN.last) / top) * 100 + '%'; this.el.tapeMark = this.el.tape.lastChild; this.keys();
    this.root.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) { e.preventDefault(); b.blur(); this.on?.(b.dataset.a, 'button', e); return; } const l = e.target.closest('[data-l]'); if (l) { l.blur(); this.on?.('line', +l.dataset.l, e); } }); this.root.addEventListener('pointerover', (e) => { const l = e.target.closest?.('[data-l]'); if (l && e.pointerType === 'mouse') this.on?.('hover', +l.dataset.l); });
  }
  text(el, v) { if (this.cache.get(el) !== v) { this.cache.set(el, v); el.textContent = v; } } cls(el, c, on) { if (el.classList.contains(c) !== on) el.classList.toggle(c,on); }
  keys() { const n = NAMES[this.dev] || NAMES.keys; for (const e of this.root.querySelectorAll('[data-k]')) { const v = n[e.dataset.k] || NAMES.keys[e.dataset.k]; if (e.tagName === 'KBD') e.textContent = v[0]; else e.innerHTML = v.map((k) => `<kbd>${k}</kbd>`).join(''); } this.hintRow?.(); }
  device(d) {
    if (d === this.dev) return;
    this.dev = d;
    this.root.classList.toggle('touch',d === 'touch');
    this.keys();
    if (this.g?.paused) this.how();
  }
  hint(list) { this.hintList = list; this.hintRow = () => { const n = NAMES[this.dev] || NAMES.keys; this.el.hints.innerHTML = this.hintList.map(([k, t]) => `<span class="key" data-h="${k}"><span>${(n[k] || n[k==='steer'?'turn':'act']).map((q) => `<kbd>${q}</kbd>`).join('')}</span>${t}</span>`).join(''); }; this.hintRow(); this.el.hints.classList.remove('off'); }
  used(k) { const e = this.el.hints.querySelector(`[data-h="${k}"]`); if (e) e.classList.add('done'); }
  show(...ids) { for (const k of ['title', 'edge', 'hud', 'result']) this.el[k].classList.toggle('on', ids.includes(k)); }
  state(s, g) { g.input.touch?.mode(s); this.g = g; this.mode = s; if (s === 'title') this.show('title'); if (s === 'edge') { this.show('edge'); this.bests(g); this.pick(g.line); } if (s === 'run') { this.show(); this.cache.delete(this.el.prox); } if (s === 'air') { this.show('hud'); this.flown++; this.oc = ""; this.wasLive = false; this.bankT = 0; this.el.prox.className = ''; this.el.open.className = ''; if (this.flown <= 3) { this.hint([['dive', 'Dive'], ['pull', 'Pull up'], ['turn', 'Turn']]); this.hintT = 0; } else this.el.hints.classList.add('off'); }
    if (s === 'canopy') { this.hint([['steer', 'Steer'], ['flare', 'Flare to land'], ['look', 'Look around']]); this.hintT = 0; this.el.open.className = ''; } if (s === 'down' || s === 'crash') { this.show(); for (const m of this.marks) m.m.style.opacity = m.o = 0; } this.root.classList.toggle('nocursor', ['run', 'air', 'canopy'].includes(s)); }
  bests(g) { LINES.forEach((l, i) => { const b = g.best(l.id); this.rows[i].querySelector('.best').textContent = b ? num(b) : ''; }); }
  pick(l) { this.rows.forEach((r, i) => r.classList.toggle('sel', LINES[i] === l)); this.el.about.textContent = l.id === 'fjord' && this.set.assist ? 'Assist on. Release to follow the line. Open and flare on cue.' : l.text; }
  say(t, c = '') { const e = this.el.say; e.textContent = t; e.className = 'on ' + c; clearTimeout(this.sayT); this.sayT = setTimeout(() => (e.className = c), 1900); }
  opened(m) { this.el.open.className = ''; }
  frame(g, dt, cam) { // while flying
    if (g.state !== 'air' || g.paused) return; const f = g.f, E = this.el, can = f.mode === 'canopy', alt = Math.max(0, g.alt); this.text(E.speed.firstChild, String(Math.round(f.speed * 3.6))); this.text(E.alt.firstChild, String(alt > 340 ? Math.round(alt / 5) * 5 : Math.round(alt))); const y = clamp(alt / this.top, 0, 1); if (Math.abs((this.ty ?? -1) - y) > 0.002) { this.ty = y; E.tapeMark.style.bottom = (y * 100).toFixed(1) + '%'; }
    this.instruments(g,cam,can);
    if (this.dev === 'touch') {
      this.cls(g.input.touch.controls,'arming',!can && (g.st <= 1.6 || f.open > 0));
      this.cls(g.input.touch.controls,'cue',can ? f.agl < 6.2 : g.level >= 2 && g.level <= 4);
    }
    const s = g.score, on = s.live && !can && s.chain > 25; this.cls(E.prox, 'on', on || (this.bankT > 0)); if (on) { this.cls(E.prox, 'bank', false); this.text(E.prox.children[0], '×' + s.mult); this.text(E.prox.children[1], num(s.chain)); this.text(E.prox.children[2], f.near < 25 ? `${Math.max(1, Math.round(f.near))} m from the rock` : 'Get close again'); this.wasLive = true; this.bankT = 0; } else if (this.wasLive && !s.live) { this.wasLive = false; this.bankT = 1.5; this.cls(E.prox, 'bank', true); this.text(E.prox.children[0], '+'); this.text(E.prox.children[1], num(s.banked)); this.text(E.prox.children[2], 'Close flying'); } if (this.bankT > 0) this.bankT -= dt;
    const lv = can ? 0 : g.level, fl = can && f.agl < 6.2 && !g.res; const c = fl ? 'fl' : lv ? 'l' + lv : ''; if (this.oc !== c) { this.oc = c; E.open.className = c;
      const key = lv === 5 ? 'pull' : 'act';
      E.open.firstChild.dataset.k = key;
      E.open.firstChild.textContent = (NAMES[this.dev] || NAMES.keys)[key][0]; E.open.lastChild.textContent = fl ? 'Hold to flare' : lv === 1 ? 'Prepare to open' : lv === 5 ? 'Pull up!' : lv >= 3 ? 'Open now!' : 'Open chute'; }
    this.hintT += dt; if (!can) { if (g.vis.y < -0.4) this.used('dive'); if (g.vis.y > 0.4) this.used('pull'); if (Math.abs(g.vis.x) > 0.4) this.used('turn'); } if (this.hintT > (can ? 9 : 16) || on || lv >= 2 || fl) E.hints.classList.add('off'); const st = g.input.locked && !can ? 1 : 0; if (st) E.stick.style.transform = `translate(${(g.input.mx * 9).toFixed(2)}vh,${(g.input.my * 9).toFixed(2)}vh)`; if (this.so !== st) { this.so = st; E.stick.style.opacity = st * 0.7; }
    const w = innerWidth, h = innerHeight; for (const m of this.marks) { const v = (this.tmp = this.tmp || cam.position.clone()).set(m.l.x, m.l.y + 5, m.l.z), d = Math.hypot(m.l.x - f.p[0], m.l.z - f.p[2]), want = can ? d < 1300 && d > 24 : g.line.land === m.l.id && g.alt < 420 && f.open === 0 && lv < 3; let o = 0; if (want) { const e = cam.matrixWorldInverse.elements, z = e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14]; if (z < -4) { v.project(cam); if (Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && !(v.y < -0.42 && (Math.abs(v.x) > 0.62 || Math.abs(v.x) < 0.5))) { o = 1; m.m.style.transform = `translate(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((0.5 - v.y * 0.5) * h).toFixed(1)}px)`; this.text(m.d, `${Math.round(d / 10) * 10} m`); } } } if (m.o !== o) { m.o = o; m.m.style.opacity = o; } } }
  instruments(g,cam,can) {
    const {route,speed,alt,tape} = this.el, f = g.f, l = g.line;
    const [name,label,bar,note] = route.children;
    const opening = f.open>0 && !can;
    this.text(name,can?'Canopy':l.name);
    const guided = l.path && this.set.guide;
    const fraction = guided?clamp(g.score.s/l.path.len,0,1):0;
    let tag = g.assisted?'Assist':guided?Math.round(fraction*100)+'%':'Free';
    let message='';
    if (can) {
      // Signed bearing to the closest landing field, including when behind.
      const distance = a=>Math.hypot(a.x-f.p[0],a.z-f.p[2]);
      const zone=LAND.reduce((a,b)=>distance(a)<distance(b)?a:b);
      const x=zone.x-f.p[0],z=zone.z-f.p[2],d=distance(zone);
      const bearing=Math.atan2(f.h[0]*z-f.h[1]*x,f.h[0]*x+f.h[1]*z);
      const cue = Math.abs(bearing)<0.25?'↑':bearing<0?'←':'→';
      tag = PLACE[zone.id];
      message = d<zone.r ? 'Over the meadow' : cue+'  '+Math.round(d)+' m to the meadow';
      if(f.agl<19) message = f.agl<6.2?'Hold through touchdown':'Flare at 5 m';
    } else if (opening) tag='Opening';
    else if(f.t<6 && this.dev==='touch') message=g.assisted?'Drag to steer · Release for assist':'Drag to steer';
    else if(f.t<7 && guided) message=g.assisted?'Release to follow the line':'Follow the streak of light';
    else if(g.score.live && f.near<25) message='Stay within 25 m for points';
    else if (guided && g.score.offBy>55 && fraction<0.96 && !g.level) {
      const [x,y,z] = l.path.at(g.score.s+120);
      const p=(this.aim ||= cam.position.clone()).set(x,y,z).applyMatrix4(cam.matrixWorldInverse);
      const arrow=Math.abs(p.x)>Math.abs(p.y) ? (p.x>0?'→':'←') : (p.y>0?'↑':'↓');
      message=arrow+'  Back to the line';
    }
    this.text(label,tag); this.text(note,message);
    bar.style.display = !can&&guided?'':'none';
    bar.firstChild.style.transform='scaleX('+fraction.toFixed(3)+')';
    speed.lastChild.style.transform='scaleX('+Math.min(1,f.speed/82).toFixed(3)+')';
    this.text(alt.lastChild,can?'m to ground':'m to landing');
    tape.style.opacity=can||opening?0:g.alt>600?0.48:1;
  }
  result(r) { const e = this.el.result, q = (s) => e.querySelector(s), s = r.score, x = r.res; let h, w; const kmh = Math.round(x.speed * 3.6); if (r.dead) { [h, w] = { late: ['Too late', 'The parachute never had time to open. Pull a little earlier.'], rock: ['Too close', `You met the rock at ${kmh} km/h.`], ground: ['Too low', 'You ran out of height. Open while the marker is in the orange.'], water: ['Too low', 'The fjord came up fast. Open while the marker is in the orange.'], cliff: ['Into the cliff', 'You steered the parachute into the wall. Turn away from it early.'], tree: ['Into the trees', 'You caught a treetop. Stay above the forest, or open over the meadow.'], house: ['Into a house', 'Somebody has to pay for that wall. Line up on the open meadow.'], hard: ['Too hard', 'You hit the ground too fast. Fly level and flare just before landing.'] }[x.why]; }
    else if (x.wet) { h = 'Wet landing'; w = 'Cold, but in one piece. Aim for grass next time.'; } else { h = x.vdown < 2.4 ? 'Soft landing' : x.vdown < 4.2 ? 'Good landing' : x.vdown < 5.8 ? 'Firm landing' : 'Hard landing'; w = x.zone ? (x.dist < 6 ? `Right in the middle of ${PLACE[x.zone.id]}.` : `${PLACE[x.zone.id]}, ${Math.round(x.dist)} metres from the middle.`) : 'Out in the open. Land in one of the marked meadows for more points.'; if (x.vdown > 5) w += ' Flare just before you touch down.'; }
    q('h2').textContent = h; q('.why').textContent = w; const rows = []; if (s.prox > 0 || !r.dead) rows.push(['Close flying', num(s.prox), s.closest < 40 ? `closest ${s.closest < 10 ? s.closest.toFixed(1) : Math.round(s.closest)} m, ×${s.best}` : '']); if (r.line.path) rows.push(['Holding the line', num(s.lineShare() * r.line.worth), Math.round(s.lineShare() * 100) + ' %']); if (s.openAt) rows.push(['Opening', num(s.open), `at ${Math.round(s.openAt)} m`]); if (!r.dead) rows.push(['Landing', num(s.land), x.wet ? '' : `touchdown ${(x.vdown).toFixed(1)} m/s`]); if (r.dead) rows.push(['Crashed', 'half', '']); rows.push(['Top speed', `${Math.round(s.top * 3.6)} km/h`, '']);
    q('dl').innerHTML = rows.map(([a, b, c]) => `<dt>${a}${c ? `<small>${c}</small>` : ''}</dt><dd>${b}</dd>`).join(''); q('.sum .num').textContent = num(r.total); q('.stars').innerHTML = r.dead ? '' : peaks(r.stars, 3); q('.rec').textContent = r.rec ? (r.old ? 'New best' : 'First time down') : r.old ? `Best ${num(r.old)}` : ''; if (!r.dead && r.stars<3) q('.rec').textContent += (q('.rec').textContent ? ' · ' : '') + 'Next ' + num(r.line.stars[r.stars]); this.root.classList.remove('nocursor'); this.show('result'); }
  // ---- pause and settings -----------------------------------------------------------------------------------
  buildPause(rows, items, note) { this.pr = rows; this.pi = items; const m = this.el.pause.querySelector('.menu'), s = this.el.pause.querySelector('.sets'); m.innerHTML = ''; s.innerHTML = ''; this.foc = []; for (const it of items) { const b = $(`<button class="item">${it.name}</button>`); b.addEventListener('click', (e) => { e.stopPropagation(); it.go(e); }); m.append(b); this.foc.push({ el: b, go: it.go }); b.addEventListener('pointerenter', () => this.focus(this.foc.findIndex((f) => f.el === b), true)); } for (const r of rows) { const e = $(`<div class="row"><span>${r.name}</span><div class="val"></div></div>`), v = e.querySelector('.val'); const draw = () => { if (r.type === 'pick') v.innerHTML = `<button aria-label="Less">←</button><span>${r.show(r.get())}</span><button aria-label="More">→</button>`; else v.innerHTML = `<div class="slide"><i style="width:${((r.get() - r.min) / (r.max - r.min)) * 100}%"></i></div>`; }; const step = (d) => { if (r.type === 'pick') { const n = r.opts.indexOf(r.get()); r.set(r.opts[(n + d + r.opts.length) % r.opts.length]); } else r.set(clamp(Math.round((r.get() + d * r.step) / r.step) * r.step, r.min, r.max)); draw(); this.tick?.(); }; draw(); e.addEventListener('click', (q) => { q.stopPropagation(); const b = q.target.closest('button'); if (b) step(b === v.firstChild ? -1 : 1); else if (r.type === 'pick') step(1); }); const drag = (q) => { const sl = v.querySelector('.slide'); if (!sl) return; const b = sl.getBoundingClientRect(); r.set(Math.round((r.min + clamp((q.clientX - b.left) / b.width, 0, 1) * (r.max - r.min)) / r.step) * r.step); draw(); }; e.addEventListener('pointerdown', (q) => { if (r.type === 'pick' || !v.contains(q.target)) return; drag(q); e.setPointerCapture(q.pointerId); e.onpointermove = drag; }); e.addEventListener('pointerup', () => { e.onpointermove = null; }); e.addEventListener('pointercancel', () => { e.onpointermove = null; }); e.addEventListener('pointerenter', () => this.focus(this.foc.findIndex((f) => f.el === e), true)); s.append(e); this.foc.push({ el: e, step, draw, r }); } this.el.pause.querySelector('.note').textContent = note || ''; this.focus(0, true); }
  how() {
    if (this.dev === 'touch') {
      this.el.pause.querySelector('.how').textContent = 'Drag to steer. Tap Open to deploy your parachute. Hold Flare just before landing.';
      return;
    }
    const n = NAMES[this.dev] || NAMES.keys, r = (k, t) => `<span class="key"><span>${(n[k] || NAMES.keys[k]).map((q) => `<kbd>${q}</kbd>`).join('')}</span>${t}</span>`; this.el.pause.querySelector('.how').innerHTML = r('dive', 'Dive') + r('pull', 'Pull up') + r('turn', 'Turn') + r('act', 'Jump, open, flare') + r('again', 'Start again') + r('view', 'Change view') + r('lines', 'Choose a line') + (this.dev === 'keys' ? '<span class="key"><span><kbd>H</kbd></span>Hide the numbers</span><span class="key"><span><kbd>M</kbd></span>Mute</span><span class="key"><span><kbd>F</kbd></span>Full screen</span><span class="key"><span><kbd>1–4</kbd></span>Pick a line</span>' : ''); }
  focus(i, quiet) { const n = this.foc.length; this.fi = (i + n) % n; this.foc.forEach((f, k) => f.el.classList.toggle('sel', k === this.fi)); if (!quiet) this.tick?.(); }
  pause(on, title = 'Paused') { this.el.pause.classList.toggle('on', on); if (on) { this.el.pause.scrollTop = 0; this.el.pause.querySelector('h2').textContent = title; this.how(); for (const f of this.foc) f.draw?.(); this.focus(0, true); this.root.classList.remove('nocursor'); } else this.root.classList.toggle('nocursor', ['run', 'air', 'canopy'].includes(this.mode)); }
  key(a) { const f = this.foc[this.fi]; if (a === 'up') this.focus(this.fi - 1); if (a === 'down') this.focus(this.fi + 1); if (a === 'left') f.step?.(-1); if (a === 'right') f.step?.(1); if (a === 'ok' || a === 'act') { if (f.go) f.go(); else f.step?.(1); } }
  // ---- loading ----------------------------------------------------------------------------------------------
  progress(v, t) { this.goalV = Math.max(this.goalV || 0, v); this.el.load.querySelector('i').style.transform = `scaleX(${this.goalV.toFixed(3)})`; if (t) this.text(document.getElementById('stage'), t); }
  ready() { this.el.load.classList.remove('on'); }
}
export function fail(title, text) { const l = document.getElementById('load'); l.classList.add('on', 'fail'); l.querySelector('h1').textContent = title; document.getElementById('stage').textContent = text; }
