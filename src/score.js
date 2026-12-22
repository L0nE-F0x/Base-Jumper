// Points for flying close, holding the line, opening at a good height and landing well.
import { clamp, sstep } from './util.js';
export const REACH = 25;
export class Score {
  constructor() { this.reset(null); }
  reset(line) { this.line = line; this.prox = 0; this.chain = 0; this.mult = 1; this.hold = 0; this.away = 0; this.closest = 99; this.onLine = 0; this.s = 0; this.top = 0; this.open = 0; this.openAt = 0; this.land = 0; this.time = 0; this.air = 0; this.live = false; this.banked = 0; this.offBy = 0; this.closeTime = 0; this.best = 1; }
  fly(f, dt) { // while the wingsuit flies
    this.time += dt; this.top = Math.max(this.top, f.speed); if (f.t > 3) this.closest = Math.min(this.closest, f.near); const d = f.near, on = d < REACH && f.t > 4 && f.speed > 22;
    if (on) { this.live = true; this.away = 0; if (d < 17) this.hold += dt; this.closeTime += dt; this.mult = Math.min(5, 1 + Math.floor(this.hold / 2.6)); this.best = Math.max(this.best, this.mult); this.chain += Math.pow(1 - d / REACH, 1.35) * 250 * (f.speed / 50) * this.mult * dt; } else if (this.live) { this.away += dt; if (this.away > 1.3) this.bank(); }
    if (this.line?.path) { const n = this.line.path.near(f.p, this.s); const gain = n.s - this.s; this.offBy = n.d; if (gain > 0 && gain < 60) { if (n.d < 46) this.onLine += gain; this.s = n.s; } else if (gain > 0) this.s = n.s; } }
  bank() { this.banked = Math.round(this.chain); this.prox += this.banked; this.chain = 0; this.hold = 0; this.mult = 1; this.live = false; this.away = 0; return this.banked; }
  opened(agl) { this.openAt = agl; this.open = Math.round(500 * sstep(60, 130, agl) * sstep(520, 300, agl)); }
  lineShare() { return this.line?.path ? clamp(this.onLine / (this.line.path.len - 260), 0, 1) : 0; }
  landed(res) { // res: { vdown, dist, r, zone }
    const soft = Math.round(500 * sstep(5.6, 1.6, res.vdown)), aim = res.zone ? Math.round(1200 * Math.pow(clamp(1 - res.dist / (res.r * 1.5), 0, 1), 0.8)) : 0; this.soft = soft; this.aim = aim; this.land = res.wet ? 0 : soft + aim + 200; }
  total() { return Math.round(this.prox + this.chain + this.lineShare() * (this.line?.worth || 0) + this.open + this.land); }
}
