// Checks the built site in a real Chrome: layout on desktops and phones, the film, the map, Play and the game.
//   node site/build.mjs && node site/check.mjs                  serves site/dist with netlify.toml's headers
//   node site/check.mjs https://your-site.netlify.app           the same checks against a live site
// Screenshots go to .cache/check/. Exit code 1 if anything fails.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'site', 'dist');
const shots = path.join(root, '.cache', 'check');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome-stable';
const ARGS = ['--enable-unsafe-webgpu', '--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan', '--use-angle=vulkan', '--use-vulkan=native', '--ignore-gpu-blocklist', '--disable-vulkan-surface', '--autoplay-policy=no-user-gesture-required'];
fs.rmSync(shots, { recursive: true, force: true });
fs.mkdirSync(shots, { recursive: true });

// ---- a small stand-in for Netlify: headers and redirects are read from netlify.toml ----------------------------
function rules() {
  const toml = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8').replace(/^\s*#.*$/gm, '');
  const headers = [], redirects = [];
  for (const block of toml.split(/^\[\[/m).slice(1)) {
    const pairs = [...block.matchAll(/^\s*([\w-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|(\d+))\s*$/gm)].map((m) => [m[1], m[2] ?? Number(m[3])]);
    const o = Object.fromEntries(pairs);
    if (block.startsWith('headers]]')) headers.push({ for: o.for, values: pairs.filter(([k]) => k !== 'for') });
    if (block.startsWith('redirects]]')) redirects.push(o);
  }
  return { headers, redirects };
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.ttf': 'font/ttf', '.txt': 'text/plain', '.xml': 'application/xml' };
async function serve() {
  const { headers, redirects } = rules();
  const match = (pattern, url) => (pattern.endsWith('*') ? url.startsWith(pattern.slice(0, -1)) : url === pattern);
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const jump = redirects.find((r) => match(r.from, url));
    if (jump) { res.writeHead(jump.status, { Location: jump.to }); return res.end(); }
    let file = path.join(dist, url.endsWith('/') ? url + 'index.html' : url);
    if (!file.startsWith(dist)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) { res.writeHead(301, { Location: url + '/' }); return res.end(); }
    let status = 200;
    if (!fs.existsSync(file)) { status = 404; file = path.join(dist, '404.html'); }
    const head = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    for (const h of headers) if (match(h.for, url)) for (const [k, v] of h.values) head[k] = v;
    const body = fs.readFileSync(file), range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (range && status === 200) {
      const a = Number(range[1]), b = range[2] ? Number(range[2]) : body.length - 1;
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${body.length}`, 'Content-Length': b - a + 1 });
      return res.end(body.subarray(a, b + 1));
    }
    res.writeHead(status, { ...head, 'Content-Length': body.length });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? '  ok  ' : ' FAIL '} ${what}`); if (!cond) failed++; return cond; };
const live = process.argv[2]?.replace(/\/$/, '');
const local = live ? null : await serve();
const base = live || local.base;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ARGS, ignoreDefaultArgs: ['--disable-gpu'] });

async function visit(name, options, url = '/') {
  const context = await browser.newContext(options);
  const page = await context.newPage(), problems = [], requests = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Automatic fallback|external Instance|WebGL|preload/i.test(m.text())) problems.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => problems.push('pageerror ' + String(e.message).slice(0, 200)));
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText || '')) problems.push(`failed ${r.url().slice(-60)} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url().slice(-80)}`); });
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(base + url, { waitUntil: 'load', timeout: 120000 });
  return { name, context, page, problems, requests };
}
const shot = (v, n, full = false) => v.page.screenshot({ path: path.join(shots, `${v.name}-${n}.jpg`), type: 'jpeg', quality: 80, fullPage: full });
const overflow = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  const wide = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && !e.closest('.stage, .beat picture, .last picture, .map-lines, .visually-hidden, .skip, dialog'); });
  return { page: document.documentElement.scrollWidth - w, elements: wide.slice(0, 5).map((e) => e.tagName + '.' + (e.getAttribute('class') || '')) };
});
const scrollThrough = async (page) => { for (let y = 0; y < 40; y++) { const end = await page.evaluate(() => { scrollBy(0, innerHeight * 0.8); return scrollY + innerHeight >= document.documentElement.scrollHeight - 2; }); await page.waitForTimeout(90); if (end) break; } await page.waitForLoadState('networkidle').catch(() => {}); };
const images = (page) => page.evaluate(() => Promise.all([...document.images].filter((i) => !i.closest('[hidden]')).map((i) => (i.complete ? i : new Promise((r) => { i.onload = i.onerror = () => r(i); setTimeout(() => r(i), 8000); })))).then((all) => all.filter((i) => !i.naturalWidth).map((i) => i.currentSrc || i.src)));

const SCREENS = [
  { name: 'desktop-1080p', viewport: { width: 1920, height: 1080 } },
  { name: 'desktop-1440x900', viewport: { width: 1440, height: 900 } },
  { name: 'laptop-1280x720', viewport: { width: 1280, height: 720 } },
  { name: 'tablet-820x1180', viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  { name: 'phone-390x844', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
  { name: 'phone-360x640', viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  { name: 'phone-sideways-844x390', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
];

for (const screen of SCREENS) {
  const { name, ...options } = screen;
  console.log(`\n${name}`);
  const v = await visit(name, options);
  const { page } = v;
  await page.evaluate(() => document.fonts.ready);
  const soon = await page.evaluate(() => document.documentElement.dataset.status !== 'playable');
  if (!soon) {
    const film = await page.waitForFunction(() => { const f = document.querySelector('.film'); return f && !f.paused && f.currentTime > 0.6 && { src: f.currentSrc.split('/').pop(), w: f.videoWidth, h: f.videoHeight }; }, null, { timeout: 20000 }).then((h) => h.jsonValue()).catch(() => null);
    ok(film && (screen.viewport.height > screen.viewport.width) === film.src.includes('tall'), `film plays (${film ? `${film.src} ${film.w}x${film.h}` : 'it did not start'})`);
  }
  const cta = await page.locator('.hero-copy a.go, .hero-copy .soon').filter({ visible: true }).first().boundingBox();
  ok(cta && cta.y + cta.height <= screen.viewport.height && cta.x >= 0, 'main button is on the first screen');
  const mark = await page.locator('.hero .wordmark svg').boundingBox();
  ok(mark && mark.y >= 40 && mark.width > 150, `title fits below the header (${mark && Math.round(mark.width)}px wide at y=${mark && Math.round(mark.y)})`);
  await shot(v, '1-first');
  await scrollThrough(page);
  const bad = await images(page);
  ok(bad.length === 0, `every picture loads${bad.length ? ': ' + bad.join(', ') : ''}`);
  const o = await overflow(page);
  ok(o.page <= 0 && o.elements.length === 0, `no sideways overflow${o.page > 0 || o.elements.length ? `: ${o.page}px ${o.elements.join(' ')}` : ''}`);
  await page.locator('#lines').scrollIntoViewIfNeeded();
  const shown = [];
  for (const id of ['fjord', 'ridge', 'gorge', 'free']) {
    await page.locator(`.line[data-line="${id}"] .line-head`).click();
    shown.push(await page.waitForFunction((id) => { const i = document.querySelector(`.line[data-line="${id}"] img`); return i.complete && i.naturalWidth > 0; }, id, { timeout: 8000 }).then(() => true).catch(() => false));
  }
  ok(shown.every(Boolean), `each line shows its picture when chosen (${shown.map(Number).join('')})`);
  await page.locator('.line[data-line="gorge"] .line-head').click();
  const map = await page.evaluate(() => ({ route: document.querySelector('.route.on')?.dataset.line, open: [...document.querySelectorAll('.line-body')].filter((b) => !b.hidden).length, place: [...document.querySelectorAll('.place.on')].map((p) => p.dataset.place).join() }));
  ok(map.route === 'gorge' && map.open === 1 && map.place === 'setra', `choosing Juvet lights its route and meadow (${JSON.stringify(map)})`);
  await page.waitForTimeout(400);
  await shot(v, '2-lines');
  for (const id of ['jump', 'controls']) { await page.evaluate((id) => document.getElementById(id).scrollIntoView({ behavior: 'instant' }), id); await page.waitForTimeout(350); await shot(v, `3-${id}`); }
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await shot(v, '4-full', true);
  if (!soon && screen.hasTouch) {
    ok(await page.locator('.keys td[data-label="Touch"]').first().isVisible(), 'touch instructions are visible');
    await page.locator('.hero-copy a.go').tap();
    await page.waitForURL('**/play/',{waitUntil:'domcontentloaded',timeout:30000});
    ok(await page.locator('#view').count() === 1, 'Play launches directly on a phone');
  }
  ok(v.problems.length === 0, `no errors, failed requests or blocked content${v.problems.length ? ': ' + [...new Set(v.problems)].join(' | ') : ''}`);
  await v.context.close();
}

// ---- reduced motion: no film until asked ---------------------------------------------------------------------
console.log('\nreduced motion');
{
  const v = await visit('reduced', { viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  await v.page.waitForTimeout(1500);
  const status = await v.page.evaluate(() => ({ soon: document.documentElement.dataset.status !== 'playable', paused: document.querySelector('.film').paused, src: document.querySelector('.film').currentSrc }));
  if (!status.soon) {
    ok(status.paused && !status.src, 'the film is neither playing nor downloaded');
    await v.page.locator('.film-toggle').click();
    ok(await v.page.waitForFunction(() => !document.querySelector('.film').paused, null, { timeout: 15000 }).then(() => true).catch(() => false), 'the play button starts it');
  }
  await v.context.close();
}

// ---- the game ------------------------------------------------------------------------------------------------
const status = await (async () => { const v = await visit('status', {}); const s = await v.page.evaluate(() => document.documentElement.dataset.status); await v.context.close(); return s; })();
if (status === 'playable') {
  console.log('\ngame at /play/');
  const v = await visit('game', { viewport: { width: 1600, height: 900 } });
  const { page } = v;
  await page.locator('.hero-copy a.go').click();
  await page.waitForURL('**/play/', { timeout: 30000 });
  await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  ok(await page.evaluate(() => window.__ready) === true, 'Play now leads to the game and it starts');
  const own = () => v.requests.filter((u) => !u.startsWith('blob:') && !u.startsWith('data:'));
  const before = own().length;
  const state = () => page.evaluate(() => ({ s: window.__g.game.state, drawn: window.__g.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2', level: window.__g.level, w: window.__g.renderer.domElement.width, h: window.__g.renderer.domElement.height, full: !!document.fullscreenElement, sound: window.__g.audio.ctx?.state }));
  await page.waitForTimeout(500);
  await page.keyboard.press('Space', { delay: 60 });
  await page.waitForFunction(() => window.__g.game.state === 'edge', null, { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.keyboard.press('Space', { delay: 60 });
  await page.waitForFunction(() => window.__g.game.state === 'air' && window.__g.game.f.t > 3, null, { timeout: 30000 });
  await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD');
  const flying = await state();
  ok(flying.s === 'air' && flying.w === 1600, `choose a line, jump and steer (${flying.drawn}, ${flying.w}x${flying.h}, quality ${flying.level}, sound ${flying.sound})`);
  await page.keyboard.press('KeyF', { delay: 60 });
  await page.waitForTimeout(700);
  ok((await state()).full, 'F switches to full screen');
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => { const c = document.getElementById('view'), i = Object.assign(document.createElement('img'), { id: 'still' }); i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; i.onload = () => res(); i.src = c.toDataURL('image/png'); c.after(i); })));
  await shot(v, 'flying');
  ok(own().slice(before).length === 0 && own().every((u) => u.startsWith(base)), `the game asks the network for nothing once loaded (${own().slice(before).join(', ') || 'no requests'})`);
  ok(v.problems.length === 0, `no errors${v.problems.length ? ': ' + [...new Set(v.problems)].join(' | ') : ''}`);
  await v.context.close();
}

// ---- addresses ----------------------------------------------------------------------------------------------
console.log('\naddresses and headers');
{
  const get = async (u) => { const r = await fetch(base + u, { redirect: 'manual' }); await r.arrayBuffer(); return r; };
  const home = await get('/');
  ok(home.status === 200 && /default-src 'self'/.test(home.headers.get('content-security-policy') || ''), 'the landing page is served with its content policy');
  const play = await get('/play/');
  ok(play.status === 200 && /text\/html/.test(play.headers.get('content-type')) && /max-age=0/.test(play.headers.get('cache-control') || ''), `/play/ is HTML and revalidated (${play.headers.get('cache-control')})`);
  ok(!play.headers.get('content-security-policy'), 'the game is not restricted by a content policy');
  for (const [from, to] of [['/play', '/play/'], ['/game', '/play/'], ['/base-jumper.html', '/play/']]) { const r = await get(from); ok([301, 302].includes(r.status) && (r.headers.get('location') || '').endsWith(to), `${from} goes to ${to} (${r.status})`); }
  const media = (await (await fetch(base + '/')).text()).match(/media\/[\w.-]+\.avif/)[0];
  ok(/immutable/.test((await get('/' + media)).headers.get('cache-control') || ''), 'media files are cached for good');
  ok((await get('/no-such-page')).status === 404, 'unknown addresses give the 404 page');
  // Fetch the initial HTML as a link preview client, without executing JS.
  const agent = {'user-agent':'WhatsApp/2.24.12.78 A'};
  for (const route of status==='playable' ? ['/', '/play/'] : ['/']) {
    const html = await (await fetch(base+route, {headers:agent})).text();
    const head = Buffer.from(html).subarray(0,1024).toString();
    const tags = Object.fromEntries([...head.matchAll(/<meta property="og:([^"]+)" content="([^"]+)">/g)].map(m=>[m[1],m[2]]));
    ok(tags.title && tags.description && tags.url?.endsWith(route) && tags.image?.startsWith('https://') &&
      tags.image === tags['image:secure_url'] && tags['image:type']==='image/jpeg' &&
      tags['image:width']==='1200' && tags['image:height']==='630' && tags['image:alt'],
      route+' has the preview in the first kilobyte');
    if (!tags.image) continue;
    const url = new URL(tags.image,base);
    const img = await fetch(live ? url : base+url.pathname,{headers:agent,redirect:'manual'});
    const bytes = Buffer.from(await img.arrayBuffer());
    ok(img.status===200 && img.headers.get('content-type')==='image/jpeg' &&
       bytes.equals(fs.readFileSync(path.join(root,'site/media/og.jpg'))),
       route+' serves the current JPEG without redirects ('+bytes.length+' bytes)');
  }
}

await browser.close();
local?.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
