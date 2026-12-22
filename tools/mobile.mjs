// node tools/mobile.mjs [https://base-jumper-game.netlify.app/] [--gl] [--quick]
// A real-time touch-only flight through the release file or a published Play link.
// --quick advances the same simulation between inputs for faster iterations.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const site = process.argv.find(s => /^https?:/.test(s));
const quick = process.argv.includes('--quick'), gl = process.argv.includes('--gl');
const tag = [site ? 'web' : 'file', gl ? 'gl' : 'gpu', quick ? 'quick' : 'full'].join('-');
const portrait = {width:390,height:844}, landscape = {width:844,height:390};
const scratch = path.join(root,'.cache');
fs.mkdirSync(scratch,{recursive:true});
const browser = await chromium.launch({
  executablePath:process.env.CHROME || '/usr/bin/google-chrome-stable',headless:true,
  args:['--enable-unsafe-webgpu','--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan',
        '--use-angle=vulkan','--use-vulkan=native','--ignore-gpu-blocklist','--disable-vulkan-surface'],
  ignoreDefaultArgs:['--disable-gpu'],env:{...process.env,TMPDIR:scratch}
});
try {
  const p = await browser.newPage({hasTouch:true,isMobile:true,viewport:portrait,deviceScaleFactor:3});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{
    if(m.type()==='error') errors.push(m.text().slice(0,120));
    if(/^(Base Jumper|Quality)/.test(m.text())) console.log(m.text());
  });
  p.on('response',r=>{if(r.status()>=400) errors.push(r.url().slice(0,100));});
  const tap = selector=>p.locator(selector).tap({timeout:6000});
  const wait = ms=>p.waitForTimeout(ms);
  const shot = async name=>{
    await wait(260);
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>{
      const canvas=document.querySelector('#view'), image=document.createElement('img');
      image.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
      image.id='still'; image.onload=()=>ok(); image.src=canvas.toDataURL(); canvas.after(image);
    })));
    await p.screenshot({path:path.join(root,'shots',tag+'-'+name+'.jpg'),scale:'css',quality:92});
    await p.evaluate(()=>document.querySelector('#still').remove());
  };
  const cdp=await p.context().newCDPSession(p);
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const center=async (selector,id)=>{
    const b=await p.locator(selector).boundingBox();
    assert(b,selector);
    return {id,x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};
  };
  const hash = [quick && 'play=fjord&state=title&hold',gl && 'gl'].filter(Boolean).join('&');
  const advance = async seconds=>{
    if(quick) await p.evaluate(s=>window.__g.step(s),seconds);
    else await wait(seconds*1000);
  };
  const until = async selector=>{
    if(quick) await p.evaluate(sel=>{
      for(let i=0;i<1200 && !document.querySelector(sel);i++) window.__g.step(.1);
    },selector);
    await p.waitForSelector(selector,{timeout:quick?2000:105000});
  };
  if (site) {
    await p.goto(site,{waitUntil:'domcontentloaded'});
    await p.screenshot({path:path.join(root,'shots',tag+'-site.jpg'),scale:'css',quality:92});
    await tap('.hero-copy a[data-play]');
    await p.waitForURL('**/play/');
    if(hash) { await p.goto(new URL('#'+hash,p.url()).href); await p.reload(); }
  } else await p.goto(pathToFileURL(path.join(root,'base-jumper.html')).href+'#'+hash);
  await p.waitForFunction(()=>window.__ready,null,{timeout:90000});
  assert.equal(await p.evaluate(()=>window.__ready),true);
  console.log('ready',await p.evaluate(()=>[__g.input.device,__g.post.w,__g.post.h,__g.renderer.info.memory.texturesSize]));
  await shot('title');
  await tap('#title .go');
  await advance(1);
  await tap('[data-l="2"]');
  assert.equal(await p.evaluate(()=>__g.game.line.id),'gorge');
  await tap('[data-l="0"]');
  await shot('edge');
  await tap('#edge .go');
  await advance(4);
  await p.touchscreen.tap(108,512);
  assert.equal(await p.evaluate(()=>__g.game.f.open),0);
  await tap('#hands .view');
  assert(await p.evaluate(()=>__g.game.chase.first));
  await tap('#hands .view');
  await tap('#hands .pause');
  assert(await p.evaluate(()=>__g.game.paused));
  await shot('paused');
  await tap('.item:text("Photo mode")');
  const a={x:122,y:312,id:1}, b={x:231,y:312,id:2};
  await send('touchStart',a,b);
  await send('touchMove',a,{...b,x:289});
  await send('touchEnd');
  await wait(220);
  assert(await p.evaluate(()=>__g.photo.active && __g.photo.fov < 42));
  await tap('#photo [data-a=photo]');
  await tap('.item:text("Continue")');
  assert(!await p.evaluate(()=>__g.game.paused));
  await p.setViewportSize(landscape); await wait(450);
  const stick=await center('#thumb',1);
  await send('touchStart',stick);
  await send('touchMove',{...stick,x:stick.x+26,y:stick.y-18});
  await advance(.22);
  assert(await p.evaluate(()=>__g.game.vis.x>.25 && __g.game.vis.y<-.2));
  await send('touchCancel');
  assert(await p.evaluate(()=>__g.input.touch.x===0 && __g.input.touch.y===0));
  await advance(10);
  await shot('landscape');
  await p.setViewportSize(portrait); await wait(450);
  await shot('flying');
  await until('#open.l2');
  console.log('Open cue');
  await shot('open');
  const steering=await center('#thumb',1), action=await center('#chute',2);
  await send('touchStart',steering);
  await send('touchStart',steering,action);
  assert(await p.evaluate(()=>__g.input.touch.steer!==null && __g.input.touch.action!==null));
  await send('touchEnd');
  await advance(4);
  assert.equal(await p.evaluate(()=>__g.game.f.mode),'canopy');
  await shot('canopy');
  await until('#open.fl');
  await send('touchStart',action);
  await advance(.15);
  assert.equal(await p.evaluate(()=>__g.input.out.brake),1);
  await shot('flare');
  await until('#result.on');
  await send('touchEnd');
  await shot('result');
  const result=await p.evaluate(()=>[__g.game.state,__g.game.res.zone?.id,__g.game.res.vdown,__g.game.score.total()]);
  console.log(result);
  assert.equal(result[0],'down');
  assert.equal(result[1],'naustet');
  await tap('#result .go');
  await advance(2);
  assert(await p.evaluate(()=>__g.game.state==='air' && !__g.input.out.brake));
  assert.deepEqual(errors,[]);
  console.log('Touch flight and restart passed');
} finally {await browser.close();}
