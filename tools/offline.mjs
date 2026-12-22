// Deterministic offline release check, including retries in the same document.
// For full-speed keyboard flights in a new desktop browser use real.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const root = fileURLToPath(new URL('../', import.meta.url));
const scratch = path.join(root,'.cache');
fs.mkdirSync(scratch,{recursive:true});
const dir = fs.mkdtempSync(path.join(scratch,'release-'));
const file = path.join(dir,'base-jumper.html');
fs.copyFileSync(path.join(root,'base-jumper.html'),file);
assert.deepEqual(fs.readdirSync(dir),['base-jumper.html']);
const browser = await chromium.launch({
  executablePath:process.argv[2] || '/usr/bin/chromium',
  headless:true,
  env:{...process.env,TMPDIR:scratch},
  args:['--enable-unsafe-webgpu','--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan','--use-angle=vulkan','--use-vulkan=native','--ignore-gpu-blocklist','--disable-vulkan-surface']
});
try {
  const p = await browser.newPage({offline:true,viewport:{width:1280,height:720}});
  const errors=[], requests=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',m=>{ if (m.type()==='error') errors.push(m.text().slice(0,250)); });
  p.on('request',r=>requests.push(r.url()));
  await p.goto(pathToFileURL(file).href+'#play=fjord&hold');
  await p.waitForFunction(()=>window.__ready,null,{timeout:60000});
  console.log(browser.version(), await p.evaluate(()=>window.__g.renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'));
  for(const [line,index] of ['fjord','ridge','gorge'].map((l,i)=>[l,i])) {
    if(index) await p.keyboard.press('l');
    await p.keyboard.press(String(index+1));
    await p.evaluate(i=>{ window.__g.game.auto=i!==0; },index);
    await p.keyboard.press('Space');
    // Sample at 60 Hz while simulating the suit at its usual 120 Hz.
    const fly=async phase=>p.evaluate(phase=>{
      const {game:G,step}=window.__g;
      for(let i=0;i<1250;i++){
        step(0.1);
        if (phase==='open' && G.level===2) return true;
        if (phase==='flare' && G.f.mode==='canopy' && G.f.agl<4.8) return true;
        if (G.state==='crash'||G.state==='down') return phase==='end';
      }
      return false;
    },phase);
    if(!index) {
      assert(await fly('open'));
      await p.keyboard.press('Space');
      assert(await fly('flare'));
      assert.match(await p.locator('#open').textContent(),/flare/i);
      await p.keyboard.down('Space');
    }
    assert(await fly('end'));
    await p.keyboard.up('Space');
    const r=await p.evaluate(()=>{
      const g=window.__g; g.step(3); const G=g.game;
      return {line:G.line.id,state:G.state,landing:G.res.zone?.id,closest:G.score.closest.toFixed(1),points:G.score.total(),saved:G.best(G.line.id)};
    });
    console.log(r);
    assert.equal(r.line,line); assert.equal(r.state,'down');
    assert.equal(r.landing,index===2?'setra':'naustet');
    assert.equal(r.saved,r.points);
  }
  // A free dive must have no hidden steering, and retry must clear the result.
  await p.keyboard.press('l');
  await p.keyboard.press('4');
  await p.evaluate(()=>{window.__g.game.auto=false;});
  await p.keyboard.press('Space');
  await p.keyboard.down('w');
  const crash=await p.evaluate(()=>{
    const {step,game}=window.__g;
    for(let i=0;i<160&&!game.shown;i++) step(0.25);
    return [game.line.id,game.assisted,game.state,game.shown];
  });
  assert.deepEqual(crash,['free',false,'crash',true]);
  await p.keyboard.up('w');
  await p.keyboard.press('r');
  assert.deepEqual(await p.evaluate(()=>{
    const {step,game}=window.__g; step(1.5);
    return [game.state,game.res,game.dead,game.shown];
  }),['air',null,false,false]);
  console.log('Free dive, crash and restart passed.');
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests.filter(u=>!u.startsWith('file:')&&!u.startsWith('blob:')),[]);
  console.log('No external requests or browser errors.');
} finally {
  await browser.close();
  fs.rmSync(dir,{recursive:true,force:true});
}
