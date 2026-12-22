// Films the website's pictures out of the game itself, so nothing on the page is mocked up.
//   npm run build && node site/capture.mjs [film] [stills] [map] [social]      (no names = all four)
// Needs Google Chrome with a GPU, ffmpeg (libsvtav1 + libx264) and ImageMagick. Writes site/media/.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const media = path.join(root, 'site', 'media');
const work = path.join(root, '.cache', 'capture');
const game = 'file://' + encodeURI(path.join(root, 'base-jumper.html'));
const CHROME = process.env.CHROME || '/usr/bin/google-chrome-stable';
const ARGS = ['--enable-unsafe-webgpu', '--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan', '--use-angle=vulkan', '--use-vulkan=native', '--ignore-gpu-blocklist', '--disable-vulkan-surface'];
const want = new Set(process.argv.slice(2));
const run = (name) => want.size === 0 || want.has(name);
process.env.SVT_LOG ??= '1'; // errors only
const FPS = 30, FADE = 0.6;

// The film is one seamless loop. Times are seconds after the jump on each line.
const FILM = [
  { line: 'ridge', from: 21.0, secs: 4.6 }, // skimming the crest towards the low sun
  { line: 'gorge', from: 12.6, secs: 4.2 }, // into the gorge
  { line: 'fjord', from: 76.5, secs: 3.6 }, // under canopy over the fjord
  { line: 'ridge', from: 0.0, secs: 3.4 },  // off the edge again
];
// "upright" ones are also framed 4:5, so phones keep the flyer in the picture
const STILLS = [
  { name: 'exit', line: 'gorge', at: 0.05, upright: true },
  { name: 'flight', line: 'ridge', at: 24, upright: true },
  { name: 'opening', line: 'ridge', at: 53.6, upright: true },
  { name: 'landing', line: 'fjord', at: 96, upright: true },
  { name: 'canopy', line: 'fjord', at: 84, upright: true },
  { name: 'line-fjord', line: 'fjord', at: 24 },
  { name: 'line-ridge', line: 'ridge', at: 38 },
  { name: 'line-gorge', line: 'gorge', at: 24 },
  { name: 'line-free', line: 'free', at: 26 },
];

fs.mkdirSync(media, { recursive: true });
fs.mkdirSync(work, { recursive: true });
if (!fs.existsSync(path.join(root, 'base-jumper.html'))) throw new Error('Build the game first: npm run build');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ARGS, ignoreDefaultArgs: ['--disable-gpu'] });

async function open(hash, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror', String(e.stack).slice(0, 500)));
  await page.goto(game + hash);
  await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  if ((await page.evaluate(() => window.__ready)) !== true) throw new Error('the game failed to start');
  return page;
}
// one canvas picture, without the interface that sits above it
const grab = (page, q = 0.94) => page.evaluate((q) => { window.__g.draw(); return document.getElementById('view').toDataURL('image/jpeg', q); }, q);
const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
const magick = (...a) => execFileSync('magick', a);
const ffmpeg = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });

// ---- the film ------------------------------------------------------------------------------------------------
async function filmClips(name, width, height, fov, lift = 0) {
  const clips = [], frames = [];
  for (const [i, shot] of FILM.entries()) {
    const dir = path.join(work, `${name}-${i}`);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const page = await open(`#play=${shot.line}&auto&hold&q=ultra`, width, height);
    await page.evaluate(([fov, from, shift, w, h]) => { const G = window.__g; if (fov) G.set.fov = fov; if (shift) { G.cam.setViewOffset(w, h, 0, shift, w, h); G.cam.updateProjectionMatrix(); } if (from > 0) G.step(from); }, [fov, shot.from, Math.round(height * lift), width, height]);
    const n = Math.round(shot.secs * FPS), tele = [];
    for (let k = 0; k < n; k++) {
      const r = await page.evaluate(() => {
        const G = window.__g; G.step(1 / 30); G.draw();
        const g = G.game, f = g.f, s = g.score, canopy = f.mode === 'canopy';
        const live = !canopy && s.live && s.chain > 25;
        return { url: document.getElementById('view').toDataURL('image/jpeg', 0.95),
          t: [Math.round(f.speed * 3.6), Math.max(0, Math.round(g.alt)), live ? s.mult : 0, live ? Math.round(s.chain) : 0, live && f.near < 25 ? Math.max(1, Math.round(f.near)) : 0, canopy ? 1 : 0] };
      });
      save(r.url, path.join(dir, String(k).padStart(4, '0') + '.jpg')); tele.push(r.t);
    }
    await page.close();
    clips.push(dir); frames.push(tele);
    console.log(`filmed ${name} ${i + 1}/${FILM.length}: ${shot.line} ${shot.from}s, ${n} frames`);
  }
  return { clips, frames };
}

// Cross-fades the clips and wraps the first one round to the end, so the loop has no seam.
function cut(clips, width, height, out) {
  const fade = Math.round(FADE * FPS), inputs = [], f = [];
  clips.forEach((dir) => inputs.push('-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg')));
  const prep = `scale=${width}:${height}:flags=lanczos,setsar=1,format=yuv420p,settb=1/${FPS},fps=${FPS}`;
  f.push(`[0:v]${prep},split[a0][a1]`);
  f.push(`[a0]trim=start_frame=${fade},setpts=PTS-STARTPTS[first]`, `[a1]trim=end_frame=${fade},setpts=PTS-STARTPTS[head]`);
  clips.slice(1).forEach((_, i) => f.push(`[${i + 1}:v]${prep}[c${i + 1}]`));
  const length = [Math.round(FILM[0].secs * FPS) - fade, ...FILM.slice(1).map((s) => Math.round(s.secs * FPS)), fade];
  const order = ['first', ...clips.slice(1).map((_, i) => `c${i + 1}`), 'head'];
  let last = order[0], total = length[0];
  for (let i = 1; i < order.length; i++) {
    const label = `x${i}`;
    f.push(`[${last}][${order[i]}]xfade=transition=fade:duration=${FADE}:offset=${((total - fade) / FPS).toFixed(4)}[${label}]`);
    total += length[i] - fade; last = label;
  }
  ffmpeg(...inputs, '-filter_complex', f.join(';'), '-map', `[${last}]`, '-c:v', 'libx264', '-preset', 'fast', '-crf', '10', out);
  return total;
}
// the telemetry, cut the same way, so the page can show the game's own numbers over its own film
function cutTelemetry(frames) {
  const fade = Math.round(FADE * FPS), parts = [frames[0].slice(fade), ...frames.slice(1), frames[0].slice(0, fade)];
  const out = parts[0].slice();
  for (let i = 1; i < parts.length; i++) { const half = Math.floor(fade / 2); out.splice(out.length - (fade - half), fade - half); out.push(...parts[i].slice(half)); }
  return out;
}

async function film() {
  const shapes = [
    { name: 'wide', w: 2560, h: 1440, fov: 0, av1: [1600, 900, 46], h264: [1280, 720, 28] },
    { name: 'tall', w: 1080, h: 1920, fov: 84, lift: 0.08, av1: [720, 1280, 48], h264: [540, 960, 29] },
  ];
  let telemetry;
  for (const s of shapes) {
    const { clips, frames } = await filmClips(s.name, s.w, s.h, s.fov, s.lift);
    const master = path.join(work, `${s.name}.mp4`);
    const total = cut(clips, s.w >= 1920 ? 1920 : s.w, s.w >= 1920 ? 1080 : s.h, master);
    const [aw, ah, acrf] = s.av1, [bw, bh, bcrf] = s.h264;
    ffmpeg('-i', master, '-vf', `scale=${aw}:${ah}:flags=lanczos`, '-an', '-c:v', 'libsvtav1', '-preset', '4', '-crf', String(acrf), '-g', '150', '-svtav1-params', 'tune=0', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(media, `film-${s.name}.av1.mp4`));
    ffmpeg('-i', master, '-vf', `scale=${bw}:${bh}:flags=lanczos`, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(bcrf), '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(media, `film-${s.name}.h264.mp4`));
    const poster = path.join(work, `${s.name}-poster.png`);
    ffmpeg('-i', master, '-frames:v', '1', poster);
    magick(poster, '-resize', `${aw}x${ah}`, '-quality', '50', path.join(media, `poster-${s.name}.avif`));
    magick(poster, '-resize', `${aw}x${ah}`, '-quality', '78', path.join(media, `poster-${s.name}.webp`));
    if (s.name === 'wide') telemetry = { fps: FPS, frames: cutTelemetry(frames) };
    console.log(`cut ${s.name}: ${(total / FPS).toFixed(1)} s`);
  }
  fs.writeFileSync(path.join(media, 'film.json'), JSON.stringify(telemetry));
}

// ---- stills --------------------------------------------------------------------------------------------------
function derive(master, name, widths = [800, 1600], fallback = 1280) {
  for (const w of widths) magick(master, '-resize', `${w}x`, '-quality', '52', path.join(media, `${name}-${w}.avif`));
  magick(master, '-resize', `${fallback}x`, '-quality', '80', path.join(media, `${name}-${fallback}.webp`));
}
async function stills() {
  fs.mkdirSync(path.join(work, 'stills'), { recursive: true });
  for (const s of STILLS) {
    const hash = `#play=${s.line}&auto&hold&q=ultra&at=${s.at}`;
    const page = await open(hash, 2560, 1440);
    await page.waitForTimeout(500);
    const file = path.join(work, 'stills', `${s.name}.jpg`);
    save(await grab(page, 0.96), file);
    await page.close();
    derive(file, s.name);
    if (s.upright) {
      const tall = await open(hash, 1440, 1800);
      await tall.waitForTimeout(500);
      const upright = path.join(work, 'stills', `${s.name}-tall.jpg`);
      save(await grab(tall, 0.96), upright);
      await tall.close();
      derive(upright, `${s.name}-tall`, [720, 1080], 1080);
    }
    console.log('still', s.name);
  }
}

// ---- the map: the game's own heights, river, falls and lines -------------------------------------------------
async function map() {
  const box = { x0: -1950, x1: 1450, z0: -2420, z1: 2440 }, step = 4;
  const page = await open('#play=fjord&hold&q=low', 800, 600);
  const data = await page.evaluate(({ box, step }) => {
    const G = window.__g, ground = G.ground;
    const W = Math.round((box.x1 - box.x0) / step), H = Math.round((box.z1 - box.z0) / step);
    const h = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) h[j * W + i] = ground.height(box.x0 + i * step, box.z0 + j * step);
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'), img = x.createImageData(W, H);
    const at = (i, j) => h[Math.max(0, Math.min(H - 1, j)) * W + Math.max(0, Math.min(W - 1, i))];
    const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * Math.max(0, Math.min(1, t)));
    const L = [-0.62, 0.55, -0.56]; // the game's low sun, from the north-west
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const y = at(i, j);
      const dx = (at(i + 2, j) - at(i - 2, j)) / (4 * step), dz = (at(i, j + 2) - at(i, j - 2)) / (4 * step);
      const n = [-dx, 1, -dz], m = Math.hypot(...n), lit = Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / m);
      const steep = Math.min(1, Math.hypot(dx, dz));
      let col = mix([24, 50, 52], [58, 72, 74], (y - 40) / 420);          // valley green to slate
      col = mix(col, [120, 112, 100], (y - 420) / 700);                   // bare rock
      col = mix(col, [88, 92, 98], steep * 0.8);                          // cliffs
      col = mix(col, [178, 188, 198], (y - 1200) / 300);                  // snow
      col = col.map((v) => v * (0.46 + 0.98 * lit));
      if (y < 0.2) col = mix([17, 58, 76], [9, 32, 48], -y / 60);         // fjord
      const band = Math.floor(y / 100), edge = y > 1 && (Math.floor(at(i + 1, j) / 100) !== band || Math.floor(at(i, j + 1) / 100) !== band);
      if (edge) col = mix(col, [255, 240, 214], band % 5 === 0 ? 0.34 : 0.14);
      const k = (j * W + i) * 4; img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const px = (p) => [(p[0] - box.x0) / step, (p[1] - box.z0) / step];
    const stroke = (pts, width, style) => { x.beginPath(); pts.forEach((p, i) => { const [u, v] = px(p); i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.lineWidth = width; x.strokeStyle = style; x.lineJoin = x.lineCap = 'round'; x.stroke(); };
    if (G.water?.line) stroke(G.water.line.map((p) => [p[0], p[1]]), 6, '#2f7a86');
    // only the named fall: the others follow stepped rock and read as stray strokes from above
    for (const f of (G.water?.fallList || []).filter((f) => f.name)) stroke((f.line || [f.top, f.end]).map((p) => [p[0], p[2]]), 3, 'rgba(226,240,242,.9)');
    const lines = G.LINES.map((l) => {
      const pts = [];
      if (l.path) for (let s = 0; s < l.path.len; s += 40) pts.push(l.path.at(s));
      if (l.path) pts.push(l.path.at(l.path.len));
      return { id: l.id, name: l.name, word: l.word, grade: l.grade, text: l.text, land: l.land, metres: l.path ? Math.round(l.path.len) : 0, pts: pts.map((p) => px([p[0], p[2]]).map((v) => Math.round(v))) };
    });
    const places = G.ui.marks.map((m) => ({ id: m.l.id, at: px([m.l.x, m.l.z]).map(Math.round) }));
    const start = G.LINES.find((l) => l.path).path.at(0);
    return { W, H, url: c.toDataURL('image/png'), lines, places, exit: px([start[0], start[2]]).map(Math.round) };
  }, { box, step });
  await page.close();
  const png = path.join(work, 'map.png');
  save(data.url, png);
  magick(png, '-quality', '62', path.join(media, 'map.avif'));
  magick(png, '-quality', '84', path.join(media, 'map.webp'));
  delete data.url;
  fs.writeFileSync(path.join(media, 'map.json'), JSON.stringify(data));
  console.log('map', data.W + 'x' + data.H);
}

// ---- the picture a shared link shows -------------------------------------------------------------------------
async function social() {
  const still = path.join(work, 'stills', 'flight.jpg');
  if (!fs.existsSync(still)) throw new Error('Run the stills step before the social step.');
  const { wordmark } = await import(pathToFileURL(path.join(root, 'src', 'ui', 'wordmark.js')).href);
  fs.writeFileSync(path.join(media, 'wordmark.svg'), wordmark.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('aria-hidden="true" ', '').replace('fill="currentColor"', 'fill="#fff7e9"') + '\n');
  const font = fs.readFileSync(path.join(root, 'assets', 'ravn.ttf')).toString('base64');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<style>@font-face{font-family:Ravn;src:url(data:font/ttf;base64,${font})}
    body{margin:0;width:1200px;height:630px;overflow:hidden;background:url(data:image/jpeg;base64,${fs.readFileSync(still).toString('base64')}) center 40%/cover;color:#fff7e9}
    i{position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,19,32,.92),rgba(7,19,32,.55) 42%,rgba(7,19,32,0) 68%),linear-gradient(0deg,rgba(7,19,32,.7),rgba(7,19,32,0) 45%)}
    div{position:absolute;left:68px;bottom:58px;width:600px}svg{width:520px;display:block;fill:#fff7e9}
    p{font:36px/1.25 Ravn;text-transform:uppercase;letter-spacing:.04em;margin:30px 0 0}b{display:inline-block;font:26px Ravn;text-transform:uppercase;letter-spacing:.08em;background:#ff7236;color:#14100c;padding:14px 22px;margin-top:26px}</style>
    <i></i><div>${wordmark}<p>Wingsuit BASE jumping<br>above a Norwegian fjord</p><b>Play in your browser</b></div>`);
  await page.evaluate(() => document.fonts.ready);
  const png = path.join(work, 'og.png');
  await page.screenshot({ path: png });
  await page.close();
  magick(png, '-quality', '86', '-interlace', 'Plane', path.join(media, 'og.jpg'));
  console.log('social card');
}

try {
  if (run('film')) await film();
  if (run('stills')) await stills();
  if (run('map')) await map();
  if (run('social')) await social();
} finally {
  await browser.close();
}
