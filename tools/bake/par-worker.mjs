import { parentPort, workerData } from 'node:worker_threads';
const { mod, fn, args, n, w, ch, sab, idx, total } = workerData, out = new Float32Array(sab), f = await (await import(mod))[fn](args);
for (let j = idx; j < n; j += total) f(j, w, ch, out);
parentPort.postMessage(1);
