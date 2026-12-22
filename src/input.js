// Keyboard, touch, mouse and gamepad become the same few numbers and the same few actions.
import { clamp } from './util.js';
const KEYS = { Space: 'act', Enter: 'ok', NumpadEnter: 'ok', KeyR: 'again', Backspace: 'back', Escape: 'pause', KeyP: 'pause', KeyC: 'view', KeyV: 'photo', Minus: 'out', Equal: 'in', KeyM: 'mute', KeyH: 'hud', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Digit1: 'n1', Digit2: 'n2', Digit3: 'n3', Digit4: 'n4', Tab: 'lines', KeyL: 'lines', KeyF: 'full' };
const PAD = ['act', 'back', 'lines', 'again', 'view', 'view', '', '', '', 'pause', '', '', 'up', 'down', 'left', 'right'];
const zone = (v) => { const a = Math.abs(v); return a < 0.13 ? 0 : Math.sign(v) * Math.pow((a - 0.13) / 0.87, 1.35); };
export class Input {
  constructor(el, set) {
    this.el = el; this.set = set; this.held = new Set(); this.on = () => {}; this.device = document.documentElement.classList.contains('mobile') ? 'touch' : 'keys'; this.mx = this.my = 0; this.kx = this.ky = 0; this.lookX = this.lookY = 0; this.btn = 0; this.pad = null; this.prev = []; this.cur = [0, 0]; this.drag = false; this.locked = false; this.out = { x: 0, y: 0, brake: 0, bl: 0, br: 0 }; this.stickHeld = false; this.captureKeys = true;
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const a = KEYS[e.code]; if (!a) return; if (this.typing(e)) return; e.preventDefault(); if (e.repeat) return; this.held.add(e.code); this.use('keys'); this.on(a, 'key', e); });
    addEventListener('keyup', (e) => { this.held.delete(e.code); if (KEYS[e.code]) this.on('-' + KEYS[e.code], 'key', e); });
    addEventListener('blur', () => { this.release(); this.on('blur', 'sys'); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.release(); this.on('blur', 'sys'); } });
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; if ( (Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) this.use('mouse'); if (this.locked) { const k = 0.0042 * this.set.sens; this.mx = clamp(this.mx + e.movementX * k, -1, 1); this.my = clamp(this.my + e.movementY * k, -1, 1); this.lookX += e.movementX * 0.0026 * this.set.sens; this.lookY += e.movementY * 0.0026 * this.set.sens; } else { this.cur[0] = (e.clientX / innerWidth) * 2 - 1; this.cur[1] = (e.clientY / innerHeight) * 2 - 1; if (this.drag) { this.lookX += e.movementX * 0.0042; this.lookY += e.movementY * 0.0042; } } });
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { this.use('touch'); return; } if (e.target.closest?.('button,a,input,select,label,[data-ui]')) return; this.use('mouse'); if (this.locked) { if (e.button === 0) this.on('act', 'mouse', e); if (e.button === 2) this.on('lookon', 'mouse', e); this.btn |= 1 << e.button; } else { this.drag = true; if (e.button === 0) this.btn |= 1; this.on('click', 'mouse', e); } });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') return; this.drag = false; this.btn &= ~(1 << e.button); if (this.locked && e.button === 0) this.on('-act', 'mouse', e); }); addEventListener('pointercancel', (e) => { if (e.pointerType !== 'mouse') return; this.drag = false; this.btn = 0; }); addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { this.wheel = clamp((this.wheel || 0) + Math.sign(e.deltaY), -3, 3); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; this.mx = this.my = 0; this.btn = 0; if (was && !this.locked && !this.letGo) this.on('unlocked', 'sys'); this.letGo = false; });
  }
  typing(e) { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'SELECT') && !['Escape'].includes(e.code); }
  use(d) { if (this.device !== d) { this.device = d; this.on('device', 'sys'); } }
  release() { this.touch?.reset(); this.held.clear(); this.btn = 0; this.drag = false; this.kx = this.ky = 0; }
  lock() { if (this.device === 'touch' || this.locked || !this.el.requestPointerLock) return; try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => { try { this.el.requestPointerLock()?.catch?.(() => {}); } catch { /* the mouse then stays free; keys still work */ } }); } catch { /* same */ } }
  unlock() { if (this.locked) { this.letGo = true; document.exitPointerLock(); } }
  h(...c) { for (const k of c) if (this.held.has(k)) return 1; return 0; }
  poll() { // gamepad buttons, once a frame
    const list = navigator.getGamepads ? navigator.getGamepads() : []; let g = null; for (const p of list) if (p && p.connected && p.mapping === 'standard') { g = p; break; } if (!g) for (const p of list) if (p && p.connected && p.axes.length >= 2 && p.buttons.length >= 10) { g = p; break; } if (this.pad && !g) this.on('padlost', 'sys'); this.pad = g; if (!g) return;
    let live = false; for (let i = 0; i < 16; i++) { const d = !!g.buttons[i]?.pressed, w = this.prev[i]; if (d !== !!w) { if (d) { live = true; this.use('pad'); } if (PAD[i]) this.on((d ? '' : '-') + PAD[i], 'pad'); } this.prev[i] = d; }
    const x = g.axes[0], y = g.axes[1]; if (Math.hypot(x, y) > 0.4 || Math.hypot(g.axes[2] || 0, g.axes[3] || 0) > 0.4) this.use('pad'); const sx = Math.abs(x) > 0.6 ? Math.sign(x) : 0, sy = Math.abs(y) > 0.6 ? Math.sign(y) : 0; if (sx && sx !== this.sx) this.on(sx < 0 ? 'left' : 'right', 'stick'); if (sy && sy !== this.sy) this.on(sy < 0 ? 'up' : 'down', 'stick'); this.sx = sx; this.sy = sy; return live;
  }
  pulse(strength,duration) {
    const motor=this.pad?.vibrationActuator;
    if(this.device!=='pad'||!motor?.playEffect||!this.set.shake) return;
    const k=strength*this.set.shake;
    try { motor.playEffect('dual-rumble',{duration,strongMagnitude:k,weakMagnitude:k*0.72})?.catch(()=>{}); } catch { /* optional hardware */ }
  }
  sample(dt, canopy) { // x: bank, y: -1 dive .. 1 pull up, brake: both toggles
    const o = this.out, inv = this.set.invert ? -1 : 1, tx = this.h('KeyD', 'ArrowRight') - this.h('KeyA', 'ArrowLeft'), ty = (this.h('KeyS', 'ArrowDown') - this.h('KeyW', 'ArrowUp')) * inv; const go = (v, t, up, down) => { const r = (t === 0 || Math.sign(t) !== Math.sign(v) ? down : up) * dt; return v < t ? Math.min(t, v + r) : Math.max(t, v - r); }; this.kx = go(this.kx, tx, 4.6, 8); this.ky = go(this.ky, ty, 4.2, 7);
    const k = Math.exp(-dt * 0.85); this.mx *= k; this.my *= k; const md = (v) => { const a = Math.abs(v); return a < 0.04 ? 0 : Math.sign(v) * Math.pow((a - 0.04) / 0.96, 1.15); }; const g = this.pad, px = g ? zone(g.axes[0]) : 0, py = g ? zone(g.axes[1]) : 0; const steer = this.locked && !canopy;
    const touch = this.touch, dx = touch?.x || 0, dy = touch?.y || 0;
    o.x = clamp(this.kx + dx + (steer ? md(this.mx) : 0) + px, -1, 1); o.y = clamp(this.ky + dy * inv + (steer ? -md(this.my) * inv : 0) + py * inv, -1, 1); const both = (touch?.action != null ? 1 : 0) || this.h('Space') || (this.btn & 1 ? 1 : 0) || (g?.buttons[0]?.pressed ? 1 : 0), lt = g?.buttons[6]?.value || 0, rt = g?.buttons[7]?.value || 0; o.brake = canopy ? Math.max(both, this.ky * inv > 0 ? this.ky * inv * 0.55 : 0, py > 0 ? py * 0.6 : 0, Math.min(lt, rt)) : 0; if (canopy) { o.x = clamp(o.x + rt - lt, -1, 1); if (o.y > 0) o.y = 0; }
    if (g) { this.lookX += zone(g.axes[2] || 0) * dt * 2.6; this.lookY += zone(g.axes[3] || 0) * dt * 1.8; } return o;
  }
}
