// A few fixed steps of quality. The body, the wing and the numbers on screen look the same on every one.
export const QUALITY = {
  low: { name: 'Low', px: 1.0e6, msaa: 0, K: 55, tiles: 1000, shafts: 0, steps: 9, near: 45, grass: 0, sharp: 0.6 },
  medium: { name: 'Medium', px: 2.1e6, msaa: 4, K: 78, tiles: 1500, shafts: 3, steps: 14, near: 70, grass: 0.5, sharp: 0.4 },
  high: { name: 'High', px: 3.75e6, msaa: 4, K: 110, tiles: 2300, shafts: 5, steps: 22, near: 100, grass: 1, sharp: 0.25 },
  ultra: { name: 'Ultra', px: 8.4e6, msaa: 4, K: 150, tiles: 3800, shafts: 6, steps: 28, near: 140, grass: 1.6, sharp: 0.2 } };
export const ORDER = ['low', 'medium', 'high', 'ultra'];
// typical milliseconds for one frame at "high" -> the step to start on
export const pick = (ms, gl) => { const o = ms < 3.6 ? 'ultra' : ms < 13.5 ? 'high' : ms < 27 ? 'medium' : 'low'; return gl && o === 'ultra' ? 'high' : o; };

// A high-density phone may have more pixels than a desktop display. Limit the
// final pass as well as the scene, including the very first shader warm-up.
export const handheld = matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches);
export const MOBILE = {
  low:    { ...QUALITY.low, px: 380000, K: 39, tiles: 700, steps: 6, near: 28 },
  medium: { ...QUALITY.medium, px: 680000, msaa: 0, K: 54, tiles: 950, shafts: 2, steps: 9, near: 42, grass: .28 },
  high:   { ...QUALITY.high, px: 1050000, msaa: 0, K: 68, tiles: 1250, shafts: 3, steps: 12, near: 58, grass: .5 },
  ultra:  { ...QUALITY.ultra, px: 1600000, msaa: 0, K: 85, tiles: 1600, shafts: 4, steps: 16, near: 75, grass: .78 }
};
