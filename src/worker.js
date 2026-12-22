import { decodeWorld, surface, normals, heightGrids, sunHeights, boxes } from './world/build.js'; import { makeCover, plantTrees, raiseTrees } from './world/cover.js';
export function buildWorld(bytes, sun, tick = () => {}) {
  const w = decodeWorld(bytes); tick(0.4); const P = surface(w); tick(0.52); const nrm = normals(P, w.sky); tick(0.56); const cover = makeCover(P, nrm, w.wet); tick(0.66); const trees = plantTrees(P, cover); tick(0.74); const grids = heightGrids(P); tick(0.86); const s = sunHeights({ near: raiseTrees(grids.near, trees), far: grids.far }, sun); tick(0.94); const bx = boxes(P); tick(1);
  return { P, nrm, grids, sun: s, boxes: bx, cover: { n: cover.n, data: cover.data }, trees };
}
if (typeof document === 'undefined' && typeof self !== 'undefined') self.onmessage = (e) => { const r = buildWorld(e.data.bytes, e.data.sun, (p) => self.postMessage({ p })); const t = [r.P.buffer, r.nrm.buffer, r.grids.near.buffer, r.grids.far.buffer, ...r.sun.near.map((a) => a.buffer), ...r.sun.far.map((a) => a.buffer), ...r.boxes.map((a) => a.buffer), r.cover.data.buffer, r.trees.buffer]; self.postMessage({ r }, t); };
