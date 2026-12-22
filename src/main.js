import { Touch } from './touch.js';
import { Photo } from './photo.js';
import { scree, ravens } from './world/alpine.js';
import * as THREE from 'three/webgpu';
import { createRenderer } from './engine.js'; import { makeNet, Terrain } from './world/terrain.js'; import { Ground } from './world/ground.js'; import { buildWorld } from './worker.js'; import { makeTextures, makeCloudShadow } from './render/textures.js'; import { Sky } from './render/sky.js'; import { Env } from './render/env.js'; import { Post } from './render/post.js'; import { Water } from './world/water.js'; import { Forest } from './world/trees.js'; import { groundMaterial, coverTexture } from './world/groundmat.js';
import { Grass } from './world/grass.js'; import { Props } from './world/props.js'; import { FlyerShadow } from './jumper/shadow.js'; import { Game } from './game.js'; import { Input } from './input.js'; import { LINES } from './lines.js'; import { Audio } from './audio.js'; import { UI, fail } from './ui/ui.js'; import { handheld, MOBILE, QUALITY, ORDER, pick } from './quality.js';
const SUN = (() => { const az = (315 * Math.PI) / 180, el = (10 * Math.PI) / 180; return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; })();
const dev = new URLSearchParams(location.hash.slice(1));
// ---- settings are kept in the browser when it allows that
const mem = {}; let kept = true; const store = { get: (k) => { try { const v = localStorage.getItem('basejumper:' + k); return v === null ? mem[k] : v; } catch { return mem[k]; } }, set: (k, v) => { mem[k] = String(v); try { localStorage.setItem('basejumper:' + k, String(v)); } catch { kept = false; } } }; try { localStorage.setItem('basejumper:test', '1'); localStorage.removeItem('basejumper:test'); } catch { kept = false; }
const BASE = { quality: 'auto', volume: 0.8, music: 0.58, sens: 1, invert: false, shake: 1, blur: 1, fov: 70, guide: true, assist: true, fps: false }, set = { ...BASE }; try { const s = JSON.parse(store.get('set') || '{}'); for (const k in BASE) if (typeof s[k] === typeof BASE[k]) set[k] = s[k]; } catch { /* start from the defaults */ } if (set.quality !== 'auto' && !QUALITY[set.quality]) set.quality = 'auto'; const keep = () => store.set('set', JSON.stringify(set));
const paint = () => new Promise((r) => { let d = false; const go = () => { if (!d) { d = true; setTimeout(r); } }; requestAnimationFrame(go); setTimeout(go, 120); });
async function boot() {
  document.documentElement.classList.toggle('mobile', handheld);
  const ui = new UI(set), canvas = document.getElementById('view'); await paint(); const T0 = performance.now(), marks = [], mark = (n) => marks.push(n + ' ' + Math.round(performance.now() - T0)); ui.progress(0.03, 'Opening the map');
  const el = document.getElementById('world'), b64 = el.textContent, bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(b64) : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); el.remove(); await paint();
  const raise = (p) => ui.progress(0.05 + p * 0.50, p < 0.45 ? 'Opening the map' : p < 0.6 ? 'Raising the mountains' : p < 0.8 ? 'Planting the forest' : 'Finding the sun');
  const worldP = new Promise((res, rej) => { const here = () => { try { res(buildWorld(bytes, SUN, raise)); } catch (e) { rej(e); } }; try { const url = URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' })), w = new Worker(url); w.onmessage = (e) => { if (e.data.r) { res(e.data.r); w.terminate(); URL.revokeObjectURL(url); } else raise(e.data.p); }; w.onerror = (e) => { e.preventDefault?.(); w.terminate(); here(); }; w.postMessage({ bytes, sun: SUN }); } catch { here(); } });
  const [world, engine] = await Promise.all([worldP, createRenderer({ canvas, samples: handheld ? 0 : 4, forceGL: dev.has('gl') || dev.has('recover'), power: dev.has('lp') ? 'low-power' : 'high-performance' }).catch((e) => ({ error: e }))]); mark('world');
  if (engine.error) { console.warn(engine.error); return fail('Sorry', 'This browser cannot draw the game. Open the file in a recent version of Chrome, Edge, Firefox or Safari, and check that graphics acceleration is switched on in its settings.'); }
  const { renderer, backend, info } = engine, gl = backend !== 'WebGPU', born = performance.now(); let gone = false;
  renderer.backend.device?.lost?.then((i) => { if (i.reason === 'destroyed' || gone) return; gone = true; renderer.setAnimationLoop(null); if (performance.now() - born < 20000) { location.hash = [location.hash.slice(1), 'recover'].filter(Boolean).join('&'); location.reload(); return; } fail('Lost the picture', 'The graphics card stopped answering. Press any key to start again.'); const again = () => location.reload(); addEventListener('keydown', again); addEventListener('pointerdown', again); }); // some computers with two graphics chips cannot show WebGPU: then start again with WebGL
  if (dev.has("recover")) { dev.delete("recover"); history.replaceState(null, "", location.pathname + location.search + (dev.size ? "#" + dev : "")); }
  console.info('Base Jumper:', backend, info.vendor, info.arch, info.name); ui.progress(0.57, 'Painting the rock'); await paint();
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.12, 80000); const net = makeNet(world), tex = makeTextures(renderer, handheld ? {size:512} : {}); ui.progress(0.61, 'Gathering clouds'); await paint(); const sky = new Sky(renderer, SUN, handheld ? {w:1536,h:512} : {}); for (const _ of sky.bake()) await paint(); const env = new Env(world, sky, makeCloudShadow(renderer)), shadow = new FlyerShadow(renderer, env, handheld ? 512 : 1024); mark('sky');
  ui.progress(0.68, 'Growing grass'); await paint(); const cover = coverTexture(world.cover), gm = groundMaterial(env, tex, cover); gm.cover = cover; const terr = new Terrain(world, net, gm.fragment); scene.add(sky.dome(), terr.mesh); const dome = scene.getObjectByName('sky'), ground = new Ground(world);
  ui.progress(0.72, 'Planting the forest'); await paint(); const forest = new Forest(renderer, env, world.trees, ground, handheld ? {tile:64,nearMax:420} : {}); scene.add(forest.group); mark('forest'); ui.progress(0.79, 'Filling the fjord'); await paint(); const water = new Water(renderer, env, ground, terr, tex, cover, net, handheld ? 512 : 1024); scene.add(water.group); mark('water'); const props = new Props(env, ground, world.sites, tex); const grass = new Grass(env, ground, world.cover, water.picNear.texture); const flock = ravens(env); scene.add(props.group, grass.mesh, scree(env,ground,tex,LINES),flock);
  const audio = new Audio(set, ground, water), input = new Input(canvas, set), post = new Post(renderer, {compact:handheld}); const game = new Game({ scene, cam, env, post, ground, shadow, set, store, input, audio, ui }); const G = (window.__g = { game, scene, cam, env, post, sky, water, forest, terr, ground, shadow, renderer, input, audio, ui, set, THREE, LINES, marks, world, props, grass });
  // ---- quality
  const profiles = handheld ? MOBILE : QUALITY;
  let recommended = handheld ? 'medium' : 'high';
  let level = recommended, auto = set.quality === 'auto';
  const apply = (id) => {
    const q = profiles[id];
    if (!q) return;
    level = id;
    const dpr = Math.max(1,Math.min(devicePixelRatio || 1,3));
    const W = Math.max(2,Math.round(innerWidth*dpr)), H = Math.max(2,Math.round(innerHeight*dpr));
    const k = Math.min(1,Math.sqrt(q.px/(W*H)));
    const cw = Math.min(Math.round(W*(handheld ? k : 1)),3840), ch = Math.round(H*cw/W);
    renderer.setSize(cw,ch,false);
    if (post.samples !== q.msaa) { post.samples = q.msaa; post.w = 0; }
    post.resize(Math.round(W*k),Math.round(H*k));
    post.sharp.value=q.sharp; terr.K=q.K; terr.budget=q.tiles; env.shafts.value=q.shafts;
    water.steps.value=q.steps; forest.reach(q.near); grass.set(q.grass);
    cam.aspect=innerWidth/innerHeight; cam.updateProjectionMatrix(); G.level=id;
  };
  G.apply = apply;
  let resizeT = 0; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => apply(level), 90); });
  const gpu = renderer.backend.device, done = () => (gpu ? gpu.queue.onSubmittedWorkDone() : new Promise((r) => { const g = renderer.backend.gl, s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); const t = performance.now(), poll = () => { const v = g.clientWaitSync(s, 0, 0); if (v === g.TIMEOUT_EXPIRED && performance.now() - t < 3000) setTimeout(poll, 1); else { g.deleteSync(s); r(); } }; poll(); })); G.done = done; const mid = new THREE.Vector3();
  const draw = () => { dome.position.copy(cam.position); game.rig.updateMatrixWorld(true); mid.copy(game.p); if (game.shHalf > 5) mid.y += 3; shadow.render(scene, mid, game.shHalf); water.update(cam.position); props.update(); flock.fly(); grass.update(cam.position, G.dt || 0.016); forest.update(cam.position); terr.update(cam); post.render(scene, cam); }; G.draw = draw;
  // ---- draw everything once behind the loading screen, so nothing has to be prepared in mid-air
  apply(auto ? recommended : set.quality); ui.progress(0.86, 'Packing the parachute'); await paint(); game.update(1 / 60); const vis = [game.wing.group, game.wind.group, game.motes.mesh, game.wake.mesh, ...Object.values(game.wind.meshes), grass.mesh], was = vis.map((o) => o.visible); vis.forEach((o) => (o.visible = true)); game.wing.update(1 / 60, 1, 0, 0, [[0, 1, 0], [0, 1, 0]], [0, 1, 0]); draw(); await done(); mark('first frame'); ui.progress(0.94, 'Checking the wind'); await paint(); draw(); await done(); vis.forEach((o, i) => (o.visible = was[i])); post.speed.value = 0.05; draw(); await done(); post.speed.value = 0;
  if (auto && !dev.has('q')) { const t = []; for (let i = 0; i < (handheld ? 5 : 9); i++) { const a = performance.now(); draw(); await done(); t.push(performance.now() - a); } t.sort((a, b) => a - b); const scale = (post.w * post.h) / 3.7e6, ms = t[t.length >> 1];
    G.bench = ms;
    if (handheld) recommended = ms > 19 ? 'low' : ms < 8 && !gl ? 'high' : 'medium';
    else {
      if (ms > 55) QUALITY.low.px = 0.55e6;
      recommended = pick(ms / Math.max(0.45, Math.min(1, 0.35 + 0.65 * scale)), gl);
    }
    apply(recommended); draw(); await done();
  }
  if (dev.has('q')) apply(dev.get('q'));
  mark('ready'); console.info('Quality', level, 'benchmark', G.bench?.toFixed?.(1), 'ms;', marks.join(', '));
  // ---- buttons
  const flying = () => ['run', 'air'].includes(game.state), pause = (on, title) => { if (game.paused === on) return; game.paused = on; ui.pause(on, title); if (!on && game.state === 'air') input.touch.mode(game.f.mode === 'canopy' ? 'canopy' : 'air'); if (!on && game.state === 'edge') ui.pick(game.line); if (on) { input.unlock(); input.release(); } else if (flying()) input.lock(); audio.ok(); };
  const go = () => { input.lock(); audio.ok(); }; const leave = () => { if (game.paused) pause(false); input.unlock(); game.toEdge('edge', true); audio.ok(); };
  const photo = G.photo = new Photo(game,draw);
  input.touch = new Touch(input, game, photo);
  ui.device(input.device);
  const act = (a, src) => {
    if (photo.active) {
      if (a === 'capture') photo.capture();
      if (a === 'hud') ui.root.classList.toggle('hideBar');
      if (['photo','back','pause','padlost'].includes(a)) {
        photo.exit();
        if (!photo.fromPause && a !== 'padlost') pause(false);
      }
      return;
    }
    if (a === 'photo') {
      if (game.state === 'crash') return ui.say('Photo mode is available on your next jump');
      photo.fromPause = game.paused;
      pause(true,'Paused');
      photo.enter(); return;
    }
    if (a[0] === '-') return; if (!['blur', 'device', 'padlost', 'unlocked', 'hover'].includes(a)) audio.start(); if (a === 'device') return ui.device(input.device); if (a === 'mute') { audio.muted = !audio.muted; audio.volume(); return ui.say(audio.muted ? 'Sound off' : 'Sound on'); } if (a === 'full') {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.().catch(() => ui.say('Full screen unavailable'));
      return;
    } if (a === 'hud') return ui.root.classList.toggle('clean');
    if (a === 'padlost') { if (flying()) { pause(true); ui.say('Gamepad disconnected'); } return; } if (a === 'blur' || a === 'unlocked') { if (flying()) pause(true); return; } if (game.paused) { if (a === 'pause' || a === 'back') pause(false); else ui.key(a); return; } if (a === 'pause') return pause(true, flying() ? 'Paused' : 'Settings');
    const s = game.state; if (a === 'line' || a === 'hover') { if (s === 'edge') { const l = LINES[src]; game.choose(l); } return; } if (a === 'again') { if (s === 'title') return; go(); return game.again(); } if (a === 'lines' || (a === 'back' && s !== 'title' && s !== 'edge')) { if (s !== 'title' && s !== 'edge') leave(); return; } if (a === 'view') { game.chase.first = !game.chase.first; game.chase.snap(); return; } if (/^n\d/.test(a)) { if (s === 'edge') game.choose(+a[1] - 1); return; }
    if (s === 'title') { if (['act', 'ok', 'click'].includes(a)) { game.toEdge('edge', false); audio.ok(); } return; } if (s === 'edge') { const i = LINES.indexOf(game.line); if (a === 'up' || a === 'left') game.choose(i - 1); if (a === 'down' || a === 'right') game.choose(i + 1); if (a === 'act' || a === 'ok') { go(); game.jump(); } return; } if (s === 'air' && (a === 'act' || (a === 'click' && (input.btn & 1)))) return game.act(); if (game.shown && (a === 'act' || a === 'ok')) { go(); game.again(); } };
  input.on = act; ui.on = act; ui.tick = () => audio.tick(); const line0 = LINES.find((l) => l.id === (dev.get('play') || store.get('line'))); game.choose(line0 || LINES[0], true);
  const yes = (v) => (v ? 'On' : 'Off'), S = (k, f) => ({ get: () => set[k], set: (v) => { set[k] = v; keep(); f?.(v); } });
  ui.buildPause([{ name: 'Quality', type: 'pick', opts: ['auto', ...ORDER], show: (v) => (v === 'auto' ? `Auto (${QUALITY[level].name})` : QUALITY[v].name), get: () => set.quality, set: (v) => { set.quality = v; auto = v === 'auto'; keep(); apply(auto ? recommended : v); } }, { name: 'Sound', type: 'range', min: 0, max: 1, step: 0.05, ...S('volume', () => audio.volume()) }, { name: 'Music', type: 'range', min: 0, max: 1, step: 0.05, ...S('music') }, ...(handheld ? [] : [{ name: 'Mouse speed', type: 'range', min: 0.3, max: 2.5, step: 0.1, ...S('sens') }]), { name: 'Up and down', type: 'pick', opts: [false, true], show: (v) => (v ? 'Reversed' : 'Normal'), ...S('invert') }, { name: 'Field of view', type: 'range', min: 58, max: 90, step: 1, ...S('fov') }, { name: 'Camera shake', type: 'range', min: 0, max: 1, step: 0.1, ...S('shake') }, { name: 'Speed blur', type: 'range', min: 0, max: 1, step: 0.1, ...S('blur') }, { name: 'Fjordlinja assist', type: 'pick', opts: [true,false], show: yes, ...S('assist') }, { name: 'Show the line', type: 'pick', opts: [true, false], show: yes, ...S('guide') }, { name: 'Frame counter', type: 'pick', opts: [false, true], show: yes, ...S('fps') }],
    [{ name: 'Continue', go: () => pause(false) }, { name: 'Start again', go: () => { pause(false); go(); game.again(); } }, { name: 'Choose a line', go: () => leave() }, ...(document.fullscreenEnabled ? [{ name: 'Full screen', go: () => act('full') }] : []), { name: 'Photo mode', go: () => act('photo') }], kept ? '' : 'This browser does not let the page store anything, so settings and best scores last until you close it.');
  // ---- the loop
  let last = performance.now(), n = 0, acc = 0, cnt = 0, bad = 0, fpsS = false; const frame = () => { const now = performance.now();
    if (handheld && n > 3 && !G.hold && !photo.active) {
      // Avoid rendering 120 identical paused frames a second.
      const hz = game.paused ? 12 : flying() ? 60 : 30;
      if (now - last < 1000/hz - 1.5) return;
    }
    const real = Math.min((now - last) / 1000, 0.25); last = now; G.dt = real; if (!G.hold) { game.update(real); if (!game.paused) env.time.value += Math.min(real, 0.05) * (game.state === 'crash' ? game.slow : 1); } if (photo.active) photo.update(Math.min(real,0.05)); audio.update(real, game); ui.frame(game, real, cam); draw(); acc += real; cnt++; n++; if (acc >= 0.5) { const f = cnt / acc; G.fps = f; if (set.fps !== fpsS) { fpsS = set.fps; ui.el.fps.style.opacity = fpsS ? 1 : 0; } if (fpsS) { ui.text(ui.el.fps, Math.round(f) + ' fps'); ui.el.fps.style.color = f >= 57 ? '#9fe0a0' : '#ffd479'; } if (flying() && !game.paused && auto && document.hasFocus()) bad = f < (handheld ? 28 : 48) ? bad + 1 : Math.max(0, bad - 0.5);
      if (auto && bad > (handheld ? 5 : 9) && (handheld || ['edge','down','crash'].includes(game.state)) && level !== 'low') {
        bad = 0; recommended = ORDER[ORDER.indexOf(level) - 1]; apply(recommended); ui.say(`Quality set to ${QUALITY[level].name} to keep it smooth`); } acc = cnt = 0; } if (n === 3) window.__ready = true; };
  ui.progress(1, 'Ready'); await paint(); game.toEdge('title', true); game.update(1 / 60); draw(); renderer.setAnimationLoop(frame); await paint(); ui.ready(); if (dev.has('cam')) { const q = dev.get('cam').split(',').map(Number), yaw = (q[3] * Math.PI) / 180, pit = (q[4] * Math.PI) / 180; G.hold = true; const place = () => { cam.position.set(q[0], q[1] < 0 ? Math.max(0, ground.height(q[0], q[2])) - q[1] : q[1], q[2]); cam.fov = q[5] || 60; cam.updateProjectionMatrix(); cam.lookAt(cam.position.x + Math.sin(yaw) * Math.cos(pit), cam.position.y + Math.sin(pit), cam.position.z - Math.cos(yaw) * Math.cos(pit)); cam.updateMatrixWorld(); }; place(); G.place = (s) => { s.split(',').map(Number).forEach((v, i) => (q[i] = v)); place(); }; ui.root.style.display = 'none'; game.rig.visible = false; game.wind.group.visible = false; } if (dev.has('hold')) G.hold = true; if (dev.has('play')) { G.hold = true; if (dev.get('state') !== 'title') { game.toEdge('edge', true); game.auto = dev.has('auto'); if (game.auto) game.jump(); } G.step = (s) => { for (let i = 0; i < Math.round(s * 60); i++) { cam.updateMatrixWorld(); game.update(1 / 60); env.time.value += 1 / 60; ui.frame(game, 1 / 60, cam); } }; G.step(+(dev.get('at') || 0.1)); if (!dev.has('hold')) G.hold = false; }
}
boot().catch((e) => { console.error(e.stack || e); window.__ready = 'error'; fail('Sorry', 'Something went wrong while building the mountain. Reload the page, or try a recent version of Chrome or Edge. (' + String(e.message || e).slice(0, 160) + ')'); });
