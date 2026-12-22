// Landscape evolution by stream-power incision (Braun & Willett's implicit scheme).
// Rivers cut, slopes collapse to a rest angle, and the drainage network organises the mountains.
export function fluvial(grid, { steps = 60, dt = 1, K = 1, m = 0.45, uplift = null, base = null, talus = 0.9, floodEvery = 5, minArea = 0, onStep = null }) {
  const { n, cell, d: h } = grid, N = n * n;
  const rec = new Int32Array(N), ndon = new Int32Array(N + 1), don = new Int32Array(N), stack = new Int32Array(N), area = new Float32Array(N), dist = new Float32Array(N);
  const off = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1], len = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2].map((v) => v * cell);
  const isBase = (k) => base[k] !== 0;
  for (let s = 0; s < steps; s++) {
    if (s % floodEvery === 0) flood(grid, base);
    // steepest receiver
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i; rec[k] = k; dist[k] = cell;
      if (isBase(k) || i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
      let best = 0; const hk = h[k];
      for (let q = 0; q < 8; q++) { const o = k + off[q], sl = (hk - h[o]) / len[q]; if (sl > best) { best = sl; rec[k] = o; dist[k] = len[q]; } }
    }
    ndon.fill(0); for (let k = 0; k < N; k++) if (rec[k] !== k) ndon[rec[k] + 1]++;
    for (let k = 0; k < N; k++) ndon[k + 1] += ndon[k];
    const fill = new Int32Array(N); for (let k = 0; k < N; k++) { const r = rec[k]; if (r !== k) don[ndon[r] + fill[r]++] = k; }
    let sp = 0; const todo = new Int32Array(N); let tp = 0;
    for (let k = 0; k < N; k++) if (rec[k] === k) { todo[tp++] = k; while (tp) { const c = todo[--tp]; stack[sp++] = c; for (let q = ndon[c]; q < ndon[c + 1]; q++) todo[tp++] = don[q]; } }
    area.fill(cell * cell); for (let q = N - 1; q >= 0; q--) { const k = stack[q]; if (rec[k] !== k) area[rec[k]] += area[k]; }
    for (let q = 0; q < N; q++) {
      const k = stack[q], r = rec[k]; if (r === k) continue;
      const U = uplift ? uplift[k] : 0, F = ((typeof K === 'number' ? K : K[k]) * dt * Math.pow(Math.max(area[k] - minArea, 0), m)) / dist[k];
      let v = (h[k] + U * dt + F * h[r]) / (1 + F);
      const lim = h[r] + (typeof talus === 'number' ? talus : talus[k]) * dist[k]; if (v > lim) v = lim; // rest angle
      h[k] = v;
    }
    if (onStep) onStep(s);
  }
  return { area, rec };
}
// Priority flood: fill closed basins so every cell drains.
export function flood(grid, base) {
  const { n, d: h } = grid, N = n * n, done = new Uint8Array(N);
  // bucketed heap
  const heap = new Int32Array(N + 1), key = new Float32Array(N + 1); let sz = 0;
  const push = (k, v) => { let i = ++sz; while (i > 1) { const p = i >> 1; if (key[p] <= v) break; key[i] = key[p]; heap[i] = heap[p]; i = p; } key[i] = v; heap[i] = k; };
  const pop = () => { const r = heap[1], v = key[sz], k = heap[sz--]; let i = 1; while (true) { let c = i << 1; if (c > sz) break; if (c < sz && key[c + 1] < key[c]) c++; if (key[c] >= v) break; key[i] = key[c]; heap[i] = heap[c]; i = c; } key[i] = v; heap[i] = k; return r; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i === 0 || j === 0 || i === n - 1 || j === n - 1 || base[k]) { done[k] = 1; push(k, h[k]); } }
  while (sz) { const k = pop(), i = k % n, j = (k / n) | 0, hk = h[k];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= n || y >= n) continue; const o = y * n + x; if (done[o]) continue; done[o] = 1; if (h[o] <= hk) h[o] = hk + 0.001; push(o, h[o]); } }
}
