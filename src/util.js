export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// critically damped spring, exact for any frame length: s = [value, velocity]
export const spring = (s, target, w, dt) => { const e = Math.exp(-w * dt), d = s[0] - target, t = (s[1] + w * d) * dt; s[0] = target + (d + t) * e; s[1] = (s[1] - w * t) * e; return s[0]; };
