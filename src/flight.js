// How the body and the canopy move through the air. Pure maths on plain arrays; fixed steps of 1/120 s.
import { clamp, lerp, sstep, damp } from './util.js';
export const STEP = 1 / 120, G = 9.81, MASS = 84, AREA = 1.5, RHO = 1.15;
export const START = { x: 807.04, z: 693.95, y: 1320.1, dir: [-0.906, -0.423] };
// control -1 (head down) .. 0 (best glide) .. 1 (full pull) -> lift and drag
export const polar = (p) => (p < 0 ? [lerp(0.361, 0.085, -p), lerp(0.139, 0.094, Math.pow(-p, 0.8))] : [lerp(0.361, 0.98, Math.pow(p, 0.85)), 0.139 + 0.075 * p + 0.33 * p * p]);
export class Flyer {
  constructor(ground) { this.ground = ground; this.reset(); }
  reset() { this.mode = 'stand'; this.p = [START.x, START.y + 1, START.z]; this.v = [0, 0, 0]; this.h = START.dir.slice(); this.bank = 0; this.bankV = 0; this.pitch = 0; this.t = 0; this.open = 0; this.speed = 0; this.load = 1; this.near = 99; this.nearPt = null; this.clear = 999; this.agl = 1300; this.brakeL = this.brakeR = 0; this.flareE = 1; this.events = []; this.canBank = 0; this.press = 0; this.g = 1; this.swing = [0, 0]; this.swV = [0, 0]; this.graze = 0; this.out = null; this.hdgRate = 0; this.tPhase = 0; this.lastProbe = 0; this.sink = 0; this.dive = 0; }
  emit(type, d) { this.events.push({ type, ...d }); }
  jump(run = 4, up = 2.4, dir = this.h) { this.mode = 'fly'; this.h = dir.slice(); this.v = [dir[0] * run, up, dir[1] * run]; this.t = 0; this.press = 0; this.emit('jump'); }
  deploy() { if (this.mode !== 'fly' || this.open > 0) return false; this.open = 1e-4; this.openV = this.speed; this.openAlt = this.agl; this.emit('deploy'); return true; }
  // input: x bank -1..1, y pitch -1 dive .. 1 pull, brake 0..1
  step(inp, dt = STEP) { this.t += dt; if (this.mode === 'fly') this.fly(inp, dt); else if (this.mode === 'canopy') this.canopy(inp, dt); this.probe(dt); }
  fly(inp, dt) {
    const v = this.v, sp = Math.hypot(v[0], v[1], v[2]), op = this.open; this.press = damp(this.press, sstep(7, 26, sp), 3.4, dt); const grip = this.press;
    // the body leans in with some inertia, quicker when the suit is loaded
    const tgt = inp.x * 1.22 * (op > 0 ? Math.max(0, 1 - op * 3) : 1), w = 4.4 + 2.6 * grip; this.bankV += ((tgt - this.bank) * w * w - this.bankV * 2 * 0.86 * w) * dt; this.bank += this.bankV * dt; this.pitch = damp(this.pitch, op > 0 ? 0.35 : inp.y, inp.y > this.pitch ? 5.2 : 4.2, dt);
    const hs = Math.hypot(v[0], v[2]); if (hs > 2.5) { const k = 1 - Math.exp(-14 * dt); let hx = lerp(this.h[0], v[0] / hs, k), hz = lerp(this.h[1], v[2] / hs, k), l = Math.hypot(hx, hz) || 1; this.h[0] = hx / l; this.h[1] = hz / l; }
    const d = sp > 0.5 ? [v[0] / sp, v[1] / sp, v[2] / sp] : [this.h[0] * 0.5, -0.86, this.h[1] * 0.5], r = [-this.h[1], 0, this.h[0]]; // right hand of the heading
    let up = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]]; const ul = Math.hypot(...up) || 1; up = up.map((q) => q / ul); const rr = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
    let [cl, cd] = polar(this.pitch); const calm = 1 + Math.min(this.pitch, 0); { const st = sstep(0.42, 0.9, -d[1]) * calm; cl += 0.62 * st; cd += 0.05 * st; const bk = Math.min(1 / Math.max(Math.cos(this.bank), 0.3) - 1, 1.5) * 0.62; cl *= 1 + bk; cd *= 1 + bk * 0.42; } const q = 0.5 * RHO * sp * sp * AREA / MASS; if (sp < 27 && this.pitch > 0) { const s = sstep(27, 17, sp) * this.pitch; cl *= 1 - 0.55 * s; cd += 0.22 * s; } cl *= 0.25 + 0.75 * grip; cd = lerp(0.42, cd, grip) + 0.045 * this.bank * this.bank;
    const cb = Math.cos(this.bank), sb = Math.sin(this.bank); let L = q * cl; const lim = 3.4 * G; if (L > lim) L = lim + (L - lim) * 0.2; let D = q * cd;
    if (op > 0) { this.open = Math.min(1, op + dt / 2.5); const o = this.open, bite = sstep(0.16, 0.62, o) * (1 - 0.35 * sstep(0.7, 1, o)); const drag = 0.5 * RHO * sp * sp * (1.2 + 26 * bite) / MASS * 0.62; D = Math.min(D + drag, 5.2 * G * (0.25 + 0.75 * sstep(0.1, 0.4, o)) + 3); L *= 1 - 0.8 * bite; if (this.open >= 1) { this.mode = 'canopy'; this.canBank = 0; this.emit('opened', { agl: this.agl }); const f = Math.hypot(v[0], v[2]); this.hdg = Math.atan2(this.h[1], this.h[0]); this.air = Math.max(6, Math.min(f, 13)); this.vy = v[1]; this.swing = [0.30, 0]; return; } }
    const side = 4.6 * sb * grip; const a = [0, 1, 2].map((i) => -d[i] * D + (up[i] * cb + rr[i] * sb) * L + r[i] * side); a[1] -= G; for (let i = 0; i < 3; i++) { v[i] += a[i] * dt; this.p[i] += v[i] * dt; } this.g = Math.hypot(a[0], a[1] + G, a[2]) / G; this.speed = Math.hypot(v[0], v[1], v[2]); this.sink = -v[1]; this.dirUp = up; this.right = rr; this.dir = d;
  }
  canopy(inp, dt) { // toggles: left and right, both together brake and flare
    const bL = clamp(Math.max(inp.brake, -inp.x * 0.75), 0, 1), bR = clamp(Math.max(inp.brake, inp.x * 0.75), 0, 1); this.brakeL = damp(this.brakeL, bL, 7, dt); this.brakeR = damp(this.brakeR, bR, 7, dt); const both = Math.min(this.brakeL, this.brakeR), turn = this.brakeR - this.brakeL, fr = clamp(-inp.y, 0, 1) * (1 - both);
    this.canBank = damp(this.canBank, turn * 0.85, 2.1, dt); this.hdgRate = Math.tan(this.canBank * 0.95) * G / Math.max(this.air, 6) * 0.92; this.hdg += this.hdgRate * dt; this.dive = damp(this.dive, fr, 1.6, dt);
    // flare: brakes trade forward speed for lift for a moment, then the wing gives up
    if (both > 0.12) this.flareE = Math.max(0, this.flareE - dt * both * 0.40); else this.flareE = Math.min(1, this.flareE + dt * 0.45); const lift = sstep(0.15, 0.85, both) * sstep(0.02, 0.4, this.flareE), stall = both > 0.75 && this.flareE < 0.03;
    const tv = 11.4 + 5.6 * this.dive - 6.2 * both, ts = -(4.6 + 4.6 * this.dive + 3.4 * Math.abs(Math.sin(this.canBank)) - 4.15 * lift + (both > 0.4 ? 1.2 * (1 - this.flareE) : 0) + (stall ? 3.6 : 0)); this.air = damp(this.air, tv, 0.95, dt); this.vy = damp(this.vy, ts, this.vy < -9 ? 1.5 : 2.3, dt); this.h[0] = Math.cos(this.hdg); this.h[1] = Math.sin(this.hdg);
    const v = this.v, k = 1 - Math.exp(-3.2 * dt); v[0] += (this.h[0] * this.air - v[0]) * k; v[2] += (this.h[1] * this.air - v[2]) * k; v[1] = this.vy; for (let i = 0; i < 3; i++) this.p[i] += v[i] * dt; this.speed = Math.hypot(...v); this.sink = -v[1]; this.bank = this.canBank; this.g = 1 + Math.abs(this.canBank) * 0.5;
    // the body swings under the wing
    const ax = [-(this.air - (this.pAir ?? this.air)) / dt * 0.11, this.canBank * 0.32]; this.pAir = this.air; for (let i = 0; i < 2; i++) { this.swV[i] += ((clamp(ax[i], -0.6, 0.6) - this.swing[i]) * 5.2 - this.swV[i] * 1.5) * dt; this.swing[i] += this.swV[i] * dt; }
  }
  probe(dt) { // where the rock is
    const p = this.p; this.lastProbe -= dt; const g = this.ground; this.agl = p[1] - Math.max(0, g.height(p[0], p[2])); if (this.mode !== 'fly' && this.mode !== 'canopy') return; const reach = this.speed * dt * 2 + 1.6; if (this.lastProbe <= 0 || this.near < this.speed * 0.05 + 3) { const h = g.closest(p[0], p[1], p[2], 48); this.lastProbe = this.near < 14 ? 0 : 1 / 40; if (h) { this.near = h.d; this.nearPt = [h.x, h.y, h.z]; this.nearN = [h.nx, h.ny, h.nz]; } else { this.near = 99; this.nearPt = null; } }
    const wet = p[1] < 0.8 && g.height(p[0], p[2]) < -0.6; if (wet) return this.touch('water', [0, 1, 0], -this.v[1]);
    if (this.nearPt && this.t > 0.9) { const n = this.nearN, dx = [0, 1, 2].map((i) => p[i] - this.nearPt[i]), s = dx[0] * n[0] + dx[1] * n[1] + dx[2] * n[2], vn = this.v[0] * n[0] + this.v[1] * n[1] + this.v[2] * n[2], R = this.mode === 'canopy' ? 1.02 : 0.62; if (this.near < R) { if (this.mode === 'fly' && Math.abs(vn) < 4.2) { this.graze += dt; const k = s < 0 ? -1 : 1; for (let i = 0; i < 3; i++) n[i] *= k; const w = vn * k; for (let i = 0; i < 3; i++) { this.v[i] -= n[i] * Math.min(w, 0) * 1.35; this.v[i] *= 1 - 0.7 * dt; this.p[i] = this.nearPt[i] + n[i] * (R + 0.02); } this.emit('graze'); } else this.touch(this.mode === 'canopy' ? 'land' : 'hit', n, Math.abs(vn)); } }
  }
  touch(kind, n, vn) { if (this.out) return; this.out = { kind, n: n.slice(), vn, speed: this.speed, vdown: -this.v[1], air: Math.hypot(this.v[0], this.v[2]), t: this.t, p: this.p.slice(), opening: this.open > 0 && this.open < 1 }; this.mode = 'done'; this.emit('touch', this.out); }
}
