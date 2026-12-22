// node tools/bake/bake.mjs  ->  assets/world.bin  (the whole landscape, compressed)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createHash } from 'node:crypto';
import { Grid } from './grid.mjs'; import { Noise } from './noise.mjs'; import { buildFar } from './far.mjs'; import { buildInner, weather, finish, flow } from './inner.mjs'; import { solveWarp } from './warp.mjs'; import { parallelRows, share } from './par.mjs'; import { EXIT } from './layout.mjs'; import { encodeField, decodeField } from '../../src/codec.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), cache = path.join(root, '.cache'); fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
const N = 2048, SK = 1024, t0 = Date.now(), log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s ${s}`);
const src = (...f) => createHash('sha1').update(f.map((v) => fs.readFileSync(path.join(root, 'tools/bake', v))).join('')).digest('hex').slice(0, 12);
const cached = async (name, key, make) => { const f = path.join(cache, `${name}-${key}.bin`); if (fs.existsSync(f)) { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.length / 4).slice(); } const d = await make(); for (const o of fs.readdirSync(cache)) if (o.startsWith(name + '-')) fs.unlinkSync(path.join(cache, o)); fs.writeFileSync(f, Buffer.from(d.buffer, d.byteOffset, d.byteLength)); return d; };
const far = Grid.centred(1024, 0, 0, 48000); far.d = await cached('far', src('noise.mjs', 'grid.mjs', 'fluvial.mjs', 'layout.mjs', 'far.mjs'), async () => buildFar(7, log).grid.d); log('surroundings');
const keyI = src('noise.mjs', 'grid.mjs', 'fluvial.mjs', 'layout.mjs', 'far.mjs', 'inner.mjs');
const raw = Grid.centred(2048, 0, 150, 8600); raw.d = await cached('macro', keyI, async () => (await buildInner(far, { n: 2048 })).d); log('valley');
const weathered = raw.clone(); weathered.d = await cached('scree', keyI, async () => { const g = raw.clone(); weather(g, { log }); return g.d; }); log('scree');
const done = weathered.clone(); { const nz = new Noise(77); for (let j = 0; j < 2048; j++) for (let i = 0; i < 2048; i++) { const x = done.X(i), z = done.Z(j); if (Math.abs(x) < 1500 && z > -2500 && z < 3200) done.d[j * 2048 + i] = finish(x, z, done.d[j * 2048 + i], nz); } }
// the lip of the exit is far sharper than the raster, so the net gets to see it at 40 cm
const lip = Grid.centred(640, EXIT.x - 6, EXIT.z - 4, 256); lip.d = await cached('lip', keyI, () => parallelRows({ mod: new URL('./inner.mjs', import.meta.url).href, fn: 'macroRows', args: { far: share(far), x0: lip.x0, z0: lip.z0, cell: lip.cell }, w: 640, h: 640 }));
const blend = (x, z) => { const e = Math.max(Math.abs(x - EXIT.x + 6), Math.abs(z - EXIT.z + 4)); return e > 126 ? 0 : e < 100 ? 1 : (126 - e) / 26; };
const H = (x, z) => { const b = blend(x, z), c = b < 1 ? H0(x, z) : 0; return b > 0 ? lip.bilinear(x, z) * b + c * (1 - b) : c; };
const H0 = (x, z) => (done.inside(x, z, 20) ? done.bilinear(x, z) : far.bilinear(x, z));
const wp = await cached('warp', src('warp.mjs') + keyI + 'b', async () => { const w = solveWarp(H, { W: 512, log }); const o = new Float32Array(w.n * w.n * 2); o.set(w.X); o.set(w.Z, w.n * w.n); return o; }); const wn = 513; log('adaptive grid');
const sh = (f) => { const s = new SharedArrayBuffer(f.length * 4); new Float32Array(s).set(f); return s; };
// the net is stored the way the game will read it, so both sides agree exactly
const NW = 512, half = 24000, wx = new Float32Array(NW * NW), wz = new Float32Array(NW * NW); { const X = wp.subarray(0, wn * wn), Z = wp.subarray(wn * wn); for (let j = 0; j < NW; j++) for (let i = 0; i < NW; i++) { const u = (i / (NW - 1)) * (wn - 1), v = (j / (NW - 1)) * (wn - 1), a = Math.min(u | 0, wn - 2), b = Math.min(v | 0, wn - 2), f = u - a, g = v - b, k = b * wn + a, bl = (A) => (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + wn] * (1 - f) + A[k + wn + 1] * f) * g; wx[j * NW + i] = bl(X); wz[j * NW + i] = bl(Z); } }
const eX = encodeField(wx, NW, 0.12), eZ = encodeField(wz, NW, 0.12), dX = decodeField(eX).data, dZ = decodeField(eZ).data;
const args = { far: share(far), macroGrid: share(raw), softGrid: share((() => { const g = raw.clone(); g.blur(2, 2); return g; })()), finGrid: share(weathered), wx: sh(dX), wz: sh(dZ), wn: NW };
const geo = await parallelRows({ mod: new URL('./final.mjs', import.meta.url).href, fn: 'geoRows', args, w: N, h: N, ch: 2 }); log('surface');
const sky = await parallelRows({ mod: new URL('./final.mjs', import.meta.url).href, fn: 'skyRows', args: { ...args, finGrid: share(done) }, w: SK, h: SK }); log('sky light');
const h = new Float32Array(N * N), d = new Float32Array(N * N); for (let k = 0; k < N * N; k++) { h[k] = geo[k * 2]; d[k] = geo[k * 2 + 1]; }
// where water has been running, for dark streaks and lush gullies
const wetG = new Grid(2048, raw.x0, raw.z0, raw.cell, flow(done)); wetG.blur(1, 1);
const { warpSampler } = await import('./final.mjs'); const at = warpSampler(NW, dX, dZ), wet = new Float32Array(SK * SK); for (let j = 0; j < SK; j++) for (let i = 0; i < SK; i++) { const [x, z] = at((i + 0.5) / SK, (j + 0.5) / SK); wet[j * SK + i] = wetG.inside(x, z, 20) ? wetG.bilinear(x, z) : 0.1; }
const parts = [eX, eZ, encodeField(h, N, 0.26), encodeField(d, N, 0.55, { dead: 0.7 }), encodeField(sky, SK, 0.035, { dead: 0.7 }), encodeField(wet, SK, 0.09, { dead: 0.8 })]; const names = ['net x', 'net z', 'height', 'rock', 'sky', 'wet'];
fs.writeFileSync(path.join(root, 'assets/world.bin'), Buffer.concat(parts)); log(parts.map((p, i) => `${names[i]} ${(p.length / 1024) | 0}K`).join(', ') + ` = ${(parts.reduce((s, p) => s + p.length, 0) / 1048576).toFixed(2)} MB`);
fs.writeFileSync(path.join(cache, 'inner-preview.bin'), Buffer.from(done.d.buffer));
