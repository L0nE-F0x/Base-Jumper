// Spread a per-cell function over all cores. Each worker rebuilds the function from its module, then fills its rows.
import { Worker } from 'node:worker_threads'; import { availableParallelism } from 'node:os';
// fn(args) must return rowFn(j, width, channels, out)
export async function parallelRows({ mod, fn, args, w, h, ch = 1, threads = Math.min(24, availableParallelism()) }) {
  const sab = new SharedArrayBuffer(w * h * ch * 4);
  await Promise.all(Array.from({ length: threads }, (_, idx) => new Promise((res, rej) => { const k = new Worker(new URL('./par-worker.mjs', import.meta.url), { workerData: { mod, fn, args, n: h, w, ch, sab, idx, total: threads } }); k.on('message', () => { res(); k.terminate(); }); k.on('error', rej); })));
  return new Float32Array(sab);
}
export const share = (g) => { const sab = new SharedArrayBuffer(g.d.length * 4); new Float32Array(sab).set(g.d); return { n: g.n, x0: g.x0, z0: g.z0, cell: g.cell, sab }; };
