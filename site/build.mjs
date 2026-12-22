// Assembles the website into site/dist: the landing page, its pictures, and the game at /play/.
//   node site/build.mjs              builds the game from source first (what Netlify runs)
//   node site/build.mjs --no-game    reuses the base-jumper.html already there
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(site, '..');
const dist = path.join(site, 'dist');
const out = path.join(dist, 'media');
const config = JSON.parse(fs.readFileSync(path.join(site, 'config.json'), 'utf8'));
const playable = config.status === 'playable';
if (!playable && config.status !== 'coming-soon') throw new Error('config.json: status must be "playable" or "coming-soon"');
// Netlify sets URL to the site's main address. Locally the social tags stay relative.
const siteUrl = (process.env.URL || config.siteUrl || '').replace(/\/$/, '');

// ---- the game ------------------------------------------------------------------------------------------------
// The one contract with the game: `npm run build` writes a self-contained base-jumper.html at the root.
if (playable && !process.argv.includes('--no-game')) {
  const r = spawnSync('npm', ['run', '--silent', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error('The game did not build, so nothing is published.');
}
const gameFile = path.join(root, 'base-jumper.html');
let gameHtml = '';
if (playable) {
  gameHtml = fs.readFileSync(gameFile, 'utf8');
  if (gameHtml.length < 1e6 || !gameHtml.includes('<canvas id="view">')) throw new Error('base-jumper.html does not look like the game, so nothing is published.');
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// ---- pictures, film, font, styles and script: each name carries a hash of its content, so it can be cached forever
const hashed = new Map();
function publish(name, bytes) {
  const ext = path.extname(name), stem = name.slice(0, -ext.length);
  const file = `${stem}.${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}${ext}`;
  fs.writeFileSync(path.join(out, file), bytes);
  hashed.set(`media/${name}`, `media/${file}`);
  return `media/${file}`;
}
const relink = (text) => text.replace(/media\/[\w.-]+\.(?:avif|webp|jpg|png|mp4|json|ttf|css|js|svg)/g, (ref) => {
  if (!hashed.has(ref)) throw new Error(`Missing file referenced by the page: ${ref}`);
  return hashed.get(ref);
});
const source = path.join(site, 'media');
for (const name of fs.readdirSync(source)) if (!/^(map\.json|wordmark\.svg)$/.test(name)) publish(name, fs.readFileSync(path.join(source, name)));
publish('ravn.ttf', fs.readFileSync(path.join(root, 'assets', 'ravn.ttf')));
publish('styles.css', Buffer.from(fs.readFileSync(path.join(site, 'styles.css'), 'utf8').replace(/url\(media\/([\w.-]+)\)/g, (m, f) => {
  const to = hashed.get(`media/${f}`); if (!to) throw new Error(`styles.css wants media/${f}`); return `url(${path.basename(to)})`;
})));
publish('main.js', fs.readFileSync(path.join(site, 'main.js')));

// ---- the page's generated parts ------------------------------------------------------------------------------
const map = JSON.parse(fs.readFileSync(path.join(source, 'map.json'), 'utf8'));
const film = JSON.parse(fs.readFileSync(path.join(source, 'film.json'), 'utf8'));
const wordmark = fs.readFileSync(path.join(source, 'wordmark.svg'), 'utf8').replace('<svg ', '<svg aria-hidden="true" focusable="false" ').replace(/\s*\n\s*/g, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PLACE = { naustet: 'Naustet', elvesletta: 'Elvesletta', setra: 'Setra', holmen: 'Holmen' };
const place = (id) => PLACE[id] || id.charAt(0).toUpperCase() + id.slice(1);
const peaks = (n) => `<svg class="peaks" viewBox="0 0 78 20" role="img" aria-label="Difficulty ${n} of 3">${[0, 1, 2].map((i) => `<path class="${i < n ? 'on' : ''}" transform="translate(${i * 27} 0)" d="M0 20 9 3l4 6 3-4 8 15z"/>`).join('')}</svg>`;
const picture = (name, alt, sizes) => `<picture><source type="image/avif" srcset="media/${name}-800.avif 800w, media/${name}-1600.avif 1600w" sizes="${sizes}"><img src="media/${name}-1280.webp" alt="${esc(alt)}" width="1280" height="720" loading="lazy" decoding="async"></picture>`;

const lines = map.lines.map((l, i) => `
        <li class="line" data-line="${l.id}" data-land="${l.land || ''}">
          <button type="button" class="line-head" aria-expanded="true" aria-controls="line-${l.id}">
            <span class="line-no">0${i + 1}</span>
            <span class="line-name">${esc(l.name)}</span>
            <span class="line-word">${esc(l.word)}</span>
            ${l.grade ? peaks(l.grade) : '<span class="peaks-none" aria-hidden="true"></span>'}
          </button>
          <div class="line-body" id="line-${l.id}">
            ${picture(`line-${l.id}`, `The view on ${l.name}`, '(min-width: 62rem) 34rem, 100vw')}
            <p>${esc(l.text)}</p>
            <p class="line-meta">${l.metres ? `${(l.metres / 1000).toFixed(1)} km marked · lands at ${place(l.land)}` : 'Four meadows to choose from'}</p>
          </div>
        </li>`).join('');

const route = (pts) => 'M' + pts.map((p) => p.join(' ')).join('L');
const label = (x, y, text, cls = '') => { const end = x > map.W * 0.62; return `<text class="${cls}" x="${x + (end ? -20 : 20)}" y="${y + 8}" text-anchor="${end ? 'end' : 'start'}">${esc(text)}</text>`; };
const overlay = `<svg class="map-lines" viewBox="0 0 ${map.W} ${map.H}" role="img" aria-label="Map of the valley showing the lines from Ravnafjellet down to the meadows">
          ${map.lines.filter((l) => l.pts.length).map((l) => `<g class="route" data-line="${l.id}"><path class="halo" d="${route(l.pts)}"/><path class="ink" d="${route(l.pts)}"/></g>`).join('\n          ')}
          ${map.places.map((p) => `<g class="place" data-place="${p.id}"><circle cx="${p.at[0]}" cy="${p.at[1]}" r="11"/>${label(p.at[0], p.at[1], place(p.id))}</g>`).join('\n          ')}
          <g class="exit"><path d="M${map.exit[0]} ${map.exit[1] - 17}l15 27h-30z"/>${label(map.exit[0], map.exit[1], 'Ravnafjellet · 1 320 m', 'big')}</g>
        </svg>`;

const [kmh, alt] = film.frames[0];
const values = {
  status: config.status,
  site_url: siteUrl,
  repo_url: config.repo,
  hud_speed: String(kmh),
  hud_alt: String(alt > 100 ? Math.round(alt / 5) * 5 : alt),
  year: String(new Date().getUTCFullYear()),
};
const parts = { wordmark, lines, map: overlay };
const fill = (html) => relink(html
  .replace(/<!--include:(\w+)-->/g, (m, k) => { if (!(k in parts)) throw new Error(`Unknown part ${k}`); return parts[k]; })
  .replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in values)) throw new Error(`Unknown value ${k}`); return esc(values[k]); }));
const page = (name) => fill(fs.readFileSync(path.join(site, name), 'utf8'));

// Keep the preview in the first kilobyte, ahead of CSS, licence text and game data.
// Use identical image metadata on the home page and direct game links.
function preview(route) {
  const image = esc(siteUrl + '/' + hashed.get('media/og.jpg'));
  const url = esc(siteUrl + route);
  const title = 'Base Jumper · Fly the Norwegian fjords';
  const desc = 'Leap from Ravnafjellet in a wingsuit. Skim the cliffs and land by the fjord. Play free on phone or desktop.';
  const alt = 'An orange wingsuit over a Norwegian fjord below the Base Jumper title';
  return [
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:image:secure_url" content="${image}">`,
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${alt}">`,
    '<meta property="og:site_name" content="Base Jumper">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${desc}">`,
    `<meta name="twitter:image" content="${image}">`,
    `<meta name="twitter:image:alt" content="${alt}">`,
    `<link rel="image_src" href="${image}">`,
    `<link rel="canonical" href="${url}">`
  ].join('\n');
}

fs.writeFileSync(path.join(dist, 'index.html'), page('index.html').replace('<!--preview-->', () => preview('/')));
fs.writeFileSync(path.join(dist, '404.html'), page('404.html'));

// ---- /play/ --------------------------------------------------------------------------------------------------
fs.mkdirSync(path.join(dist, 'play'), { recursive: true });
if (playable) {
  const html = gameHtml.replace('<meta charset="utf-8">', '')
    .replace('<html lang="en">', '<html lang="en" prefix="og: https://ogp.me/ns#">')
    .replace('<head>', () => '<head>\n<meta charset="utf-8">\n' + preview('/play/'));
  fs.writeFileSync(path.join(dist, 'play', 'index.html'), html);
} else {
  fs.writeFileSync(path.join(dist, 'play', 'index.html'), page('coming-soon.html'));
}

// ---- for search engines --------------------------------------------------------------------------------------
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n${siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : ''}`);
if (siteUrl) fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...(playable ? ['/play/'] : [])].map((u) => `  <url><loc>${esc(siteUrl + u)}</loc></url>`).join('\n')}\n</urlset>\n`);

const size = (dir) => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`site/dist: ${config.status}, ${(size(dist) / 1048576).toFixed(1)} MB, ${fs.readdirSync(out).length} media files${siteUrl ? ', ' + siteUrl : ''}`);
