// Bundles everything into one HTML file: three.js, game code, worker, styles and the baked landscape.
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dev = process.argv.includes('--dev'), t0 = Date.now(), P = (f) => path.join(root, f);
const opt = { bundle: true, write: false, minify: !dev, format: 'iife', target: 'es2022', legalComments: 'none', logLevel: 'warning' };
const worker = (await build({ ...opt, entryPoints: [P('src/worker.js')] })).outputFiles[0].text;
const main = (await build({ ...opt, entryPoints: [P('src/main.js')], define: { __WORKER__: JSON.stringify(worker) }, alias: { 'three/addons': P('node_modules/three/examples/jsm') } })).outputFiles[0].text;
const css = fs.readFileSync(P('src/ui/style.css'), 'utf8').replace('/*FONT*/', 'data:font/ttf;base64,' + fs.readFileSync(P('assets/ravn.ttf')).toString('base64')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, dev ? '\n' : ''), html = fs.readFileSync(P('src/ui/index.html'), 'utf8'), data = fs.readFileSync(P('assets/world.bin')).toString('base64');
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const note = `<!--\nBase Jumper. The landscape, textures, lettering and sound are made by the code in this file.\n\nIt contains three.js, used under this licence:\n\n${fs.readFileSync(P('node_modules/three/LICENSE'), 'utf8').trim()}\n-->\n`;
const out = html.replace('<head>', () => '<head>\n' + note).replace('/*CSS*/', () => css).replace('<!--DATA-->', () => `<script id="world" type="text/plain">${data}</script>`).replace('<!--MAIN-->', () => `<script>${safe(main)}</script>`);
const file = P(process.argv.find((a) => a.startsWith('--out='))?.slice(6) || 'base-jumper.html'); fs.writeFileSync(file, out); console.log(`${path.basename(file)} ${(out.length / 1048576).toFixed(2)} MB (code ${(main.length / 1024) | 0}K, landscape ${(data.length / 1024) | 0}K) in ${Date.now() - t0} ms`);
