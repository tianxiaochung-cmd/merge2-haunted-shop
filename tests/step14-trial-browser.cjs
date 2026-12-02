const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const { PNG } = require(process.env.PNG_MODULE || 'pngjs');

const root = path.join(__dirname,'..');
const output = fs.mkdtempSync(path.join(os.tmpdir(),'haunted-trial-'));
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png',
  '.svg':'image/svg+xml','.wav':'audio/wav','.ogg':'audio/ogg','.ttf':'font/ttf'};
const server = http.createServer((req,res)=>{
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if (pathname === '/favicon.ico') return res.writeHead(204).end();
  const file = path.resolve(root,pathname === '/' ? 'index.html' : '.'+pathname);
  if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const state = p => p.evaluate(()=>[JSON.stringify({...localStorage}),document.querySelector('#money').textContent,
  document.querySelector('#wave').textContent,document.querySelector('#vitals').textContent]);
const low = {coins:0,levels:{unlocked:1,stars:{}},blitzBest:0,inventory:{}};
const high = {coins:99999,levels:{unlocked:20,stars:{1:3}},blitzBest:9000,inventory:{hammer:7,rainbow:12}};
function palette(image){
  const {data}=PNG.sync.read(image), values=new Set();
  for (let i=0;i<data.length;i+=68) values.add(`${data[i]>>3}.${data[i+1]>>3}.${data[i+2]>>3}`);
  return values.size;
}
async function cameraCheck(p,context,touch){
  const field=p.locator('#field'), first=p.locator('.plot').nth(0), second=p.locator('.plot').nth(1);
  const points=async()=>Promise.all([first,second].map(async plot=>{
    const b=await plot.boundingBox();
    return {x:b.x+b.width/2,y:b.y+b.height/2};
  }));
  const distance=([a,b])=>Math.hypot(a.x-b.x,a.y-b.y);
  const b=await field.boundingBox(), [start]=await points();
  const tap=async(locator)=>touch?locator.tap():locator.click();
  const drag=async (at,dx,dy,button='left')=>{
    await p.mouse.move(at.x,at.y);
    await p.mouse.down({button});
    await p.mouse.move(at.x+dx,at.y+dy,{steps:5});
    await p.mouse.up({button});
  };
  const initial=await points();
  let send;
  if(touch){
    const session=await context.newCDPSession(p);
    send=(type,pts)=>session.send('Input.dispatchTouchEvent',{type,
      touchPoints:pts.map(([x,y,id=1])=>({x,y,id}))});
  }
  await tap(p.getByRole('button',{name:/Opening order/}));
  await tap(p.locator('[data-action="buy"]'));
  if(touch){
    await send('touchStart',[[start.x,start.y]]);
    await send('touchMove',[[start.x+35,start.y+22]]);
    await send('touchEnd',[]);
  } else await drag(start,35,22);
  const panned=await points();
  assert.ok(Math.hypot(panned[0].x-start.x,panned[0].y-start.y)>15,'drag must move a plot');
  assert.ok(Math.abs(distance(panned)-distance(initial))<2,'pan must not zoom or orbit');
  assert.match(await p.locator('[data-action="buy"]').innerText(),/\(2\)/,'drag must not deploy');
  assert.equal(await p.locator('#plot-list').inputValue(),'','drag must not select a plot');
  const center={x:b.x+b.width*.52,y:b.y+b.height*.52};
  const reset=()=>tap(p.getByRole('button',{name:'Reset view'}));
  await reset();
  if(touch){
    const cx=center.x,cy=center.y;
    await send('touchStart',[[cx-25,cy,1]]);
    await send('touchStart',[[cx-25,cy,1],[cx+25,cy,2]]);
    await send('touchMove',[[cx-44,cy,1],[cx+44,cy,2]]);
    await send('touchEnd',[[cx-44,cy,1]]);
    await send('touchEnd',[]);
  } else {
    await p.mouse.move(center.x,center.y);
    await p.mouse.wheel(0,-160);
    await p.waitForFunction(prev=>{
      const [a,b]=[...document.querySelectorAll('.plot')].slice(0,2).map(el=>el.getBoundingClientRect());
      return Math.hypot(a.x-b.x,a.y-b.y)>prev*1.1;
    },distance(initial));
  }
  const zoomed=await points();
  assert.ok(distance(zoomed)>distance(initial)*1.10,'wheel/pinch must zoom in');
  assert.match(await p.locator('[data-action="buy"]').innerText(),/\(2\)/,'pinch must not deploy');
  await tap(p.getByRole('button',{name:'Zoom out'}));
  assert.ok(distance(await points())<distance(zoomed),'zoom out button must work');
  await tap(p.getByRole('button',{name:'Zoom in'}));
  await reset();
  const before=await field.screenshot();
  if(touch) {
    await tap(p.getByRole('button',{name:'Rotate view'}));
    await send('touchStart',[[center.x,center.y]]);
    await send('touchMove',[[center.x+66,center.y-15]]);
    await send('touchEnd',[]);
  } else await drag(center,66,-15,'right');
  const rotated=await points();
  assert.ok(Math.abs((rotated[1].y-rotated[0].y)-(initial[1].y-initial[0].y))>3,'orbit must change plot alignment');
  const after=await field.screenshot();
  assert.ok(palette(after)>100 && !before.equals(after),'orbit must render a different nonblank battlefield');
  if(touch){
    const viewport=p.viewportSize();
    await p.setViewportSize({width:viewport.height,height:viewport.width});
    await p.locator('#rotate-screen').waitFor();
    assert.equal(await p.locator('main').evaluate(el=>el.inert),true);
    await p.setViewportSize(viewport);
    await p.locator('#rotate-screen').waitFor({state:'hidden'});
    await field.screenshot();
    const restored=await points();
    assert.ok(Math.hypot(restored[0].x-rotated[0].x,restored[0].y-rotated[0].y)<1,'resizing must preserve the chosen camera angle');
  }else{
    await p.getByRole('button',{name:'Rotate view'}).press('Shift+ArrowLeft');
    assert.notDeepEqual(await points(),rotated,'keyboard orbit must work');
  }
  await reset();
  assert.deepEqual(await points(),initial,'reset must restore framing');
  if(touch){
    await send('touchStart',[[start.x,start.y]]);
    await send('touchMove',[[start.x+18,start.y+12]]);
    await send('touchCancel',[]);
    await reset();
    assert.equal(await p.locator('#plot-list').inputValue(),'','gesture cancellation must not select a plot');
  }
  await tap(first);
  assert.match(await p.locator('[data-action="buy"]').innerText(),/\(1\)/,'tap after camera gestures must deploy only once');
}
async function displayAndTargets(p,context,touch){
  const fullscreen=p.getByRole('button',{name:'Fullscreen',exact:true});
  const mouseOrTouch=(x,y)=>touch?p.touchscreen.tap(x,y):p.mouse.click(x,y);
  const tap=el=>touch?el.tap():el.click();
  const field=p.locator('#field');
  let rect=await field.boundingBox();
  await mouseOrTouch(rect.x+5,rect.y+5);
  await p.waitForFunction(()=>document.querySelector('#fullscreen').getAttribute('aria-pressed')==='true');
  const native=await p.evaluate(()=>!!document.fullscreenElement);
  assert.ok(native || await p.locator('html').evaluate(el=>el.classList.contains('trial-theater')));
  await tap(fullscreen);
  await p.waitForFunction(()=>document.querySelector('#fullscreen').getAttribute('aria-pressed')==='false');
  const site=p.locator('.battle-target[data-type=site]').first();
  const marked = (locator,yes) => locator.and(p.locator(`[aria-pressed="${yes}"]`)).waitFor();
  await tap(site);
  await marked(site,true);
  assert.equal(await fullscreen.getAttribute('aria-pressed'),'false','voluntary exit persists for the page');
  rect=await field.boundingBox();
  await mouseOrTouch(rect.x+5,rect.y+5);
  await marked(site,false);
  if(!touch){
    await site.press('Enter');
    await marked(site,true);
    await site.press('Escape');
    await marked(site,false);
  }
  await tap(p.getByRole('button',{name:/Opening order/}));
  await tap(p.locator('[data-action=buy]'));
  const box=p.getByRole('button',{name:'Box select'});
  await tap(box);
  const a=[rect.x+5,rect.y+5], b=[rect.x+rect.width-5,rect.y+rect.height-5];
  if(touch){
    const session=await context.newCDPSession(p);
    const send=(type,pt)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{x:pt[0],y:pt[1]}]:[]});
    await send('touchStart',a); await send('touchMove',b);
    await p.locator('#target-marquee').waitFor();
    await send('touchEnd');
  }else{
    await p.mouse.move(...a); await p.mouse.down();
    await p.mouse.move(...b);
    await p.locator('#target-marquee').waitFor();
    await p.mouse.up();
  }
  await p.waitForFunction(()=>document.querySelector('#target-status').textContent==='7 targets marked');
  assert.equal(await p.locator('[data-type=site][aria-pressed=true]').count(),3);
  assert.equal(await p.locator('[data-type=resident][aria-pressed=true]').count(),4);
  assert.match(await p.locator('[data-action=buy]').innerText(),/\(2\)/);
  const resident=p.locator('[data-type=resident][data-kind=specter]');
  assert.ok(await resident.locator('progress').isVisible(),'boxed resident shows health');
  await tap(resident);
  await p.waitForFunction(()=>document.querySelector('#target-status').textContent==='1 target marked');
  assert.equal(await resident.locator('.target-hp-value').textContent(),'25 / 25');
  const before=await resident.getAttribute('aria-label');
  await tap(p.locator('#primary'));
  await p.waitForFunction(label=>{
    const npc=document.querySelector('[data-type=resident][data-kind=specter]');
    return !npc || npc.getAttribute('aria-label')!==label;
  },before,{timeout:6000});
  await mouseOrTouch(...a);
  await resident.locator('.target-hp-value').waitFor({state:'hidden'});
  const damaged=await resident.locator('progress').evaluate(bar=>[bar.value,bar.max,bar.getBoundingClientRect().width]);
  assert.ok(damaged[0]<damaged[1]&&damaged[2]>0,'damaged unselected resident retains visible bar');
  const enemy=p.locator('[data-type=enemy]:visible:enabled').first();
  await enemy.waitFor();
  assert.ok(await enemy.locator('progress').isVisible(),'unselected monster always shows a health bar');
  // Moving targets no longer have two consecutive frames at the same coordinates.
  const hit=await enemy.boundingBox();
  await mouseOrTouch(hit.x+hit.width/2,hit.y+hit.height/2);
  const markedEnemy=p.locator('[data-type=enemy][aria-pressed=true]');
  await markedEnemy.locator('.target-hp-value').waitFor();
  assert.match(await markedEnemy.locator('.target-hp-value').textContent(),/^\d+ \/ \d+$/);
  await mouseOrTouch(...a);
  await p.locator('.battle-target[aria-pressed=true]').first().waitFor({state:'detached'});
  if(touch){
    const landscape=p.viewportSize();
    await p.setViewportSize({width:landscape.height,height:landscape.width});
    const dialog=p.getByRole('dialog',{name:'Rotate your phone'});
    await dialog.waitFor();
    assert.ok(await p.locator('main').evaluate(el=>el.inert));
    assert.equal(await dialog.evaluate(el=>el===document.activeElement),true);
    const paused=await p.locator('#clock').textContent();
    await p.waitForTimeout(1200);
    assert.equal(await p.locator('#clock').textContent(),paused);
    await p.setViewportSize(landscape);
    await dialog.waitFor({state:'hidden'});
    assert.equal(await p.locator('#primary').textContent(),'Pause');
    await p.waitForFunction(old=>document.querySelector('#clock').textContent!==old,paused);
  }
  console.log(`${touch?'Mobile':'Desktop'}: ${native?'native':'in-page'} fullscreen, direct/multi-target selection, damage, clear${touch?', rotation gate and battle resume':''}`);
  await p.reload();
  await p.locator('#cards button').nth(2).waitFor();
}
async function portraitFallback(browser,base,issues){
  const context=await browser.newContext({viewport:{width:320,height:568},hasTouch:true,isMobile:true});
  try {
    const p=await context.newPage();
    p.on('pageerror',e=>issues.push(e.message));
    p.on('console',msg=>{if(msg.type()==='error')issues.push(msg.text());});
    await p.addInitScript(()=>{
      for (const method of ['requestFullscreen','webkitRequestFullscreen']){
        Object.defineProperty(Element.prototype,method,{value:undefined});
      }
    });
    await p.goto(base+'/trial.html');
    const prompt=p.getByRole('dialog',{name:'Rotate your phone'});
    await prompt.waitFor();
    assert.ok(await p.locator('main').evaluate(el=>el.inert));
    assert.equal(await p.locator('#clock').textContent(),'0:00');
    await prompt.screenshot({path:path.join(output,'320x568-rotate.png')});
    await prompt.getByRole('button',{name:'Fullscreen'}).tap();
    assert.ok(await p.locator('html.trial-theater').count());
    assert.equal(await p.evaluate(()=>!!document.fullscreenElement),false);
    await p.setViewportSize({width:568,height:320});
    await prompt.waitFor({state:'hidden'});
    await p.getByRole('button',{name:'Fullscreen'}).tap();
    assert.equal(await p.locator('html.trial-theater').count(),0);
    await p.getByRole('button',{name:/Opening order/}).tap();
    await p.getByRole('button',{name:'Start wave'}).tap();
    assert.equal(await p.getByRole('button',{name:'Pause'}).count(),1);
    assert.equal(await p.locator('html.trial-theater').count(),0);
    console.log('320x568: initial portrait gate and fullscreen API fallback');
  } finally {await context.close();}
}
async function actorCheck(p,touch,w,h){
  const tap=el=>touch?el.tap():el.click();
  // Observe poses delivered to the real renderer, not a separate animation fixture.
  await p.evaluate(()=>{
    const pose=TrialActors.pose, frames=new Map();
    window.actorFrames=frames;
    TrialActors.pose=function(rig,distance,time,moving,motion){
      pose(rig,distance,time,moving,motion);
      const key=rig.skin;
      const data=frames.get(key) || [];
      if (data.length>=360) data.shift();
      const part=rig.parts;
      const limbs=key==='cat' ? [...part.legs.map(p=>p.position.y),part.tail.rotation.y]
        : key==='scarecrow' ? part.arms.map(({arm})=>arm.rotation.z)
        : [...rig.legs.map(p=>p?.rotation.x ?? 0),...rig.arms.map(p=>p.rotation.y),rig.torso.rotation.z];
      data.push({distance,rise:rig.body.position.y,limbs,moving,motion});
      frames.set(key,data);
    };
  });
  for (const [i,kind] of ['cat','scarecrow','zombie'].entries()){
    await tap(p.locator(`#levels button:nth-child(${i+1})`));
    await tap(p.getByRole('button',{name:/Opening order/}));
    await tap(p.locator('#primary'));
    await p.waitForFunction(key=>{
      const active=window.actorFrames.get(key)?.filter(f=>f.moving && f.motion) || [];
      const span=values=>Math.max(...values)-Math.min(...values);
      return key==='cat' ? active.length>10 && [0,1,2,3].every(i=>span(active.map(f=>f.limbs[i]))>.04) &&
          active.some(f=>f.limbs.slice(0,4).filter(y=>y<.24).length>=2) && span(active.map(f=>f.limbs[4]))>.25
        : key==='scarecrow' ? active.some(f=>f.rise<.02) && active.some(f=>f.rise>.18) && span(active.map(f=>f.limbs[0]))>.15
        : active.some(f=>Math.abs(f.limbs[0]+f.limbs[1])>.17) && span(active.map(f=>f.limbs[2]))>.15 &&
          span(active.map(f=>f.limbs[4]))>.13 && active.every(f=>f.rise<=0);
    },kind);
    const actor=p.locator(`[data-type=resident][data-kind=${kind}]`);
    await actor.waitFor();
    const clip=async suffix=>{
      const b=await actor.boundingBox(), field=await p.locator('#field').boundingBox();
      const x=Math.max(field.x,b.x+b.width/2-48), y=Math.max(field.y,b.y+b.height/2-40);
      const region={x,y,width:Math.min(96,field.x+field.width-x),height:Math.min(80,field.y+field.height-y)};
      return p.screenshot({clip:region,path:path.join(output,`${w}x${h}-${kind}-${suffix}.png`)});
    };
    const first=await clip('stride-a');
    await p.waitForTimeout(220);
    const second=await clip('stride-b');
    assert.ok(!first.equals(second) && palette(second)>12,`${kind}: rendered frames must change and contain scene detail`);
    await tap(p.locator('#primary'));
    await p.evaluate(key=>window.actorFrames.get(key).splice(0),kind);
    await p.waitForFunction(key=>window.actorFrames.get(key)?.length>=3,kind);
    assert.ok(await p.evaluate(key=>{
      const f=window.actorFrames.get(key);
      return f.every(frame=>!frame.moving && frame.distance===f[0].distance && frame.rise===f[0].rise);
    },kind),`${kind}: pause must stop locomotion`);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  await tap(p.locator('#levels button:nth-child(2)'));
  await tap(p.getByRole('button',{name:/Opening order/}));
  await p.evaluate(()=>window.actorFrames.delete('scarecrow'));
  await tap(p.locator('#primary'));
  await p.waitForFunction(()=>window.actorFrames.get('scarecrow')?.some(f=>f.moving && f.distance>.07));
  assert.ok(await p.evaluate(()=>window.actorFrames.get('scarecrow').every(f=>!f.motion && f.rise===0)));
  await p.emulateMedia({reducedMotion:'no-preference'});
  console.log(`${w}x${h}: four paws and tail, scarecrow landings and arms, zombie asymmetry, pause and reduced motion`);
  await p.reload();
  await p.locator('#cards button').nth(2).waitFor();
}
async function residentCheck(p,touch,w,h){
  await p.evaluate(()=>{
    const create=HauntedTrial.create,makeActor=TrialActors.create,makeClassicActor=ClassicArt.actor;
    const qa=window.residentQA={actors:[]};
    TrialActors.create=kind=>{
      const rig=makeActor(kind);
      qa.actors.push({kind,model:rig.model});return rig;
    };
    ClassicArt.actor=kind=>{
      const rig=makeClassicActor(kind);
      qa.actors.push({kind,model:rig.model});return rig;
    };
    HauntedTrial.create=level=>{
      const run=qa.run=create(level), npc=qa.npc=run.worldTargets.find(e=>e.type==='resident');
      qa.advance=run.tick;
      run.tick=()=>{};
      const cell=run.map.build.reduce((a,b)=>{
        const dist=c=>Math.hypot(HauntedDefense.row(c,run.map)-npc.r,HauntedDefense.col(c,run.map)-npc.c);
        return dist(b)<dist(a)?b:a;
      });
      run.board.clear();run.board.set(cell,{tier:8,id:-1,ready:0,lastFire:-Infinity});
      const begin=run.begin;
      run.begin=()=>{
        if(!begin())return false;
        run.enemies.push({id:-100,kind:'heavy',progress:0,speed:0,hp:100000,maxHp:100000,damage:0,slow:[],
          ...HauntedDefense.routePoint(run.map,0)});
        return true;
      };
      return run;
    };
  });
  const press=async el=>touch?el.tap({force:true}):el.click({force:true});
  await press(p.locator('#levels button:nth-child(2)'));
  await press(p.getByRole('button',{name:/Opening order/}));
  await press(p.locator('#primary'));
  const pick=async kind=>{
    const b=p.locator(`[data-type="resident"][data-kind="${kind}"]`);
    await b.waitFor();await press(b);
    await p.locator(`[data-type="resident"][data-kind="${kind}"][aria-pressed="true"]`).waitFor();
    assert.ok(await p.evaluate(()=>residentQA.run.targetIds.has(residentQA.npc.id)));
  };
  const kind=await p.evaluate(()=>residentQA.npc.kind);
  await pick(kind);
  const death=await p.evaluate(()=>{
    const {npc,run,advance}=residentQA;
    for(let i=0;i<80&&npc.hp;i++)advance();
    return {hp:npc.hp,due:npc.respawnAt,at:run.time,earned:npc.coins,
      bounty:run.ledger.filter(e=>e.kind==='residentBounty').map(e=>e.delta)};
  });
  assert.equal(death.hp,0);assert.equal(death.due-death.at,45000);
  assert.deepEqual(death.bounty,[death.earned]);
  await p.locator(`[data-type="resident"][data-kind="${kind}"]`).waitFor({state:'detached'});
  assert.ok(await p.evaluate(kind=>residentQA.actors.filter(r=>r.kind===kind).every(r=>!r.model.parent),kind));
  const timing=await p.evaluate(()=>{
    const {npc,run,advance}=residentQA;
    const at=run.time;
    run.pause();for(let i=0;i<60;i++)advance();const paused=run.time===at;run.pause();
    for(let i=0;i<899;i++)advance();
    return {paused,before:run.time-at,hp:npc.hp};
  });
  assert.deepEqual(timing,{paused:true,before:44950,hp:0});
  const after=await p.evaluate(at=>{
    const {npc,run,advance}=residentQA;
    const random=Math.random;Math.random=()=>0;
    try{advance();}finally{Math.random=random;}
    return {ms:run.time-at,kind:npc.kind,full:npc.hp===npc.maxHp,life:npc.life};
  },death.at);
  assert.equal(after.ms,45000);assert.equal(after.life,1);assert.ok(after.full);assert.notEqual(after.kind,kind);
  await pick(after.kind);
  assert.ok(await p.evaluate(kind=>residentQA.actors.some(r=>r.kind===kind&&r.model.visible&&r.model.parent&&
    r.model.getObjectByName('Friendly resident badge')&&r.model.getObjectByProperty('isMesh',true)?.material),after.kind));
  const shot=await p.locator('#field').screenshot({path:path.join(output,`resident-${w}.png`)});
  assert.ok(palette(shot)>24);
  const second=await p.evaluate(()=>{
    const {npc,run,advance}=residentQA, TD=HauntedDefense;
    const dist=c=>Math.hypot(TD.row(c,run.map)-npc.r,TD.col(c,run.map)-npc.c);
    const cell=run.map.build.reduce((a,b)=>dist(b)<dist(a)?b:a);
    run.board.clear();run.board.set(cell,{tier:8,id:-2,ready:0,lastFire:-Infinity});
    for(let i=0;i<80&&npc.hp;i++)advance();
    return {hp:npc.hp,bounty:run.ledger.filter(e=>e.kind==='residentBounty').map(e=>e.delta)};
  });
  assert.deepEqual(second,{hp:0,bounty:[death.earned]});
  await p.locator('#ledger summary').click();
  assert.equal(await p.locator('#ledger-items li').filter({hasText:'Resident bounty'}).count(),1);
  console.log(`${w}x${h}: ${kind} earns ${death.earned}; ${after.kind} respawns and is selectable at 45.00s, second takedown earns 0`);
}
async function combatCheck(p,touch,w,h){
  const tap=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  await p.evaluate(()=>{
    const make=HauntedTrial.create, effects=TrialEffects.create, hit=TowerAudio.hit;
    const makeActor=TrialActors.create, pose=TrialActors.pose;
    const qa=window.step16QA={};window.step16Audio=0;
    TrialActors.create=function(kind){
      const rig=makeActor(kind);
      if(qa.tier===3 && kind==='heavy' && !qa.rig) qa.rig=rig;
      if(qa.tier===2) qa.trafficRigs.push({rig,kind});
      return rig;
    };
    TrialActors.pose=(rig,distance,time,moving,motion,bite)=>{
      pose(rig,distance,time,moving,motion,bite);
      if(rig!==qa.rig || !qa.run?.combat.possession?.start) return;
      if(moving && Math.abs(rig.legs[0].rotation.x)>.01) qa.walking=true;
      if(bite>0 && rig.body.position.z>.04) qa.strike=true;
    };
    TowerAudio.hit=(...args)=>{if(hit(...args))window.step16Audio++;};
    HauntedTrial.create=function(i){
      const run=make(i);
      if(i!==0 || !qa.tier) return run;
      qa.run=run;
      run.board.clear();
      run.board.set(24,{tier:qa.tier,id:-1,ready:0,aim:null,lastFire:-Infinity});
      const begin=run.begin;
      run.begin=()=>{
        if(!begin())return false;
        const add=(id,kind,progress,speed=0)=>({id,kind,progress,hp:500,maxHp:500,slow:[],speed,damage:1,
          ...HauntedDefense.routePoint(run.map,progress)});
        run.enemies.push(add(-100,'heavy',7.4,qa.tier===3?.9:0),
          add(-99,'imp',qa.tier===3?6.65:qa.tier===2?6.62:6.9,qa.tier===3?.05:0),
          add(-98,'flying',qa.tier===2?5.83:6.6));
        return true;
      };
      return run;
    };
    TrialEffects.create=(...args)=>{
      const view=effects(...args), draw=view.draw;
      const root=args[0].children.at(-1), seen=new Map();
      qa.root=root;
      view.draw=(run,selected,motion,alpha,now)=>{
        draw(run,selected,motion,alpha,now);
        root.traverse(node=>{
          const tex=node.material?.map;
          if(!node.visible || !tex?.isDataTexture || !node.material.opacity || seen.get(tex.image.width)?.has(tex))return;
          assertTexture(tex);
          if(!seen.has(tex.image.width))seen.set(tex.image.width,new Set());
          seen.get(tex.image.width).add(tex);
        });
        qa.frames=Object.fromEntries([...seen].map(([width,set])=>[width,set.size]));
        qa.clock=run.time;
        qa.motion=motion;
        if(qa.tier===2&&qa.run===run){
          const active=qa.trafficRigs.filter(({rig})=>rig.model.visible&&rig.model.parent===args[0]);
          const size=kind=>kind==='boss'?.5:['heavy','elite'].includes(kind)?.32:kind==='cat'?.24:.28;
          const {map}=run,terrain=args[0].getObjectByName('Battle path');
          const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
          const dirt=(c,r)=>{
            ray.set(new THREE.Vector3(c-(map.width-1)/2,2,r-(map.height-1)/2),down);
            return ray.intersectObject(terrain,false).length>0;
          };
          const door=HauntedDefense.routePoint(map,-map.leadIn-1.12),mouth=HauntedDefense.routePoint(map,0);
          qa.sill=Array.from({length:17},(_,i)=>i/16).every(t=>
            dirt(door.c+(mouth.c-door.c)*t,door.r+(mouth.r-door.r)*t));
          qa.friends ||= active.filter(({rig})=>rig.model.getObjectByName('Friendly resident badge')).length===4;
          const raiders=[];
          for(const {rig} of active){
            const {x,z}=rig.model.position,r=z+(map.height-1)/2,c=x+(map.width-1)/2;
            const resident=!!rig.model.getObjectByName('Friendly resident badge');
            if(!resident)raiders.push(rig.model.position);
            if(resident?!HauntedDefense.residentCanStand(map,r,c)||dirt(c,r):!dirt(c,r))
              qa.outside??={r,c,time:run.time,resident};
          }
          if(raiders.length>=4&&run.time>950)qa.roadsObserved=true;
          for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
            const a=active[i],b=active[j],p=a.rig.model.position,q=b.rig.model.position;
            qa.trafficMargin=Math.min(qa.trafficMargin,Math.hypot(p.x-q.x,p.z-q.z)-size(a.kind)-size(b.kind));
          }
        }
        qa.host=run.combat.possession?.start!=null;
        if(qa.tier===3 && qa.host && qa.rig){
          const {host}=run.combat.possession, mark=document.querySelector('.host-marker');
          const next=HauntedDefense.routePoint(run.map,host.progress-.08), angle=qa.rig.model.rotation.y;
          const position=`${mark.style.left}:${mark.style.top}`;
          qa.startAt??=host.progress;qa.markerAt??=position;
          if(host.progress<qa.startAt && position!==qa.markerAt) qa.reverse=true;
          if((next.r-host.r)*Math.cos(angle)+(next.c-host.c)*Math.sin(angle)>.06) qa.rearFacing=true;
          if(mark.hasAttribute('data-strike')) qa.markStrike=true;
          if(run.enemies.find(e=>e.id===-99)?.slow.some(s=>s.amount===.2)) qa.slow=true;
        }
        qa.names=root.children.map(s=>s.name);
        if(qa.tier===2||qa.tier===8){
          const wind=run.combat.visuals.find(s=>s.kind==='wind'), rig=wind&&args[3](wind);
          const fx=root.getObjectByName(`Attack FX: ${qa.tier===2?'gust':'gale'}`);
          if(rig && fx?.children[0]?.material.map){
            const sprite=fx.children[0], camera=args[2];
            const mouth=ShopVisuals.windMouth(rig,qa.tier,new THREE.Vector3());
            const origin=fx.getWorldPosition(new THREE.Vector3());
            const cast=qa.windCasts.get(wind.id)??{origin,tex:sprite.material.map,
              mouth:origin.distanceTo(mouth)<.16,start:wind.start,duration:wind.until-wind.start};
            qa.windCasts.set(wind.id,cast);
            const along=(origin.x-cast.origin.x)*wind.axis.c+(origin.z-cast.origin.z)*wind.axis.r;
            cast.visible ||= cast.mouth&&fx.children.length===1&&sprite.quaternion.angleTo(camera.quaternion)<1e-5&&
              along>.6&&cast.tex!==sprite.material.map&&sprite.material.opacity>.75;
          }
        }
        const bat=root.getObjectByName('Attack FX: bat');
        if(bat){
          const angle=bat.children[0].userData.parts.left.rotation.z;
          if(!qa.batPose.includes(angle))qa.batPose.push(angle);
        }
        qa.hits=run.combat.stats.tiers[(qa.tier || 1)-1].hits;
      };
      return view;
    };
    function assertTexture(tex){
      const {data}=tex.image;
      let drawn=0,clear=0;
      for(let i=3;i<data.length;i+=4){if(data[i]>8) drawn++;else if(!data[i])clear++;}
      if(drawn<8 || !clear || tex.magFilter!==THREE.NearestFilter) throw Error('Invalid pixelfx texture');
    }
  });
  const expected={1:'flame',2:'gust',3:'bat',4:'ray',5:'spray',6:'pulse',7:'head',8:'gale'};
  for (const tier of [2,4,5,6,3,7,8,1]){
    await p.evaluate((tier)=>{
      const qa=window.step16QA;qa.tier=tier;qa.hits=0;qa.names=[];qa.batPose=[];qa.host=false;
      Object.assign(qa,{rig:null,run:null,startAt:null,markerAt:null,reverse:false,walking:false,
        strike:false,rearFacing:false,markStrike:false,slow:false,windCasts:new Map(),
        trafficRigs:[],trafficMargin:Infinity,outside:null,roadsObserved:false,friends:false,sill:false});
    },tier);
    await tap('#levels button:nth-child(2)');
    await tap('#levels button:nth-child(1)');
    await tap('#cards button:nth-child(2)');
    await p.locator('#plot-list').selectOption('24');
    assert.match(await p.locator('#selection').innerText(),new RegExp(`T${tier}`));
    const field=p.locator('#field');
    const before=await field.screenshot();
    if (tier===7) await p.emulateMedia({reducedMotion:'reduce'});
    await tap('#primary');
    // Effects can expire sooner than a screenshot (especially on software GL).
    await p.waitForFunction(kind=>window.step16QA.names.includes(`Attack FX: ${kind}`),expected[tier]);
    if(tier===2){
      await p.waitForFunction(()=>window.step16QA.roadsObserved);
      const proof=await p.evaluate(()=>{
        const {trafficMargin,outside,friends,sill}=window.step16QA;
        return {trafficMargin,outside,friends,sill};
      });
      assert.ok(proof.trafficMargin>=-.000002&&!proof.outside&&proof.friends&&proof.sill,JSON.stringify(proof));
      console.log(`${w}x${h}: trial doorway ribbon, road-bound raiders and marked roaming residents`);
    }
    if (tier===3){
      const marker=p.locator('.host-marker:not([hidden])');
      await marker.waitFor();
      await p.waitForFunction(()=>window.step16QA.host && /\d\.\ds/.test(document.querySelector('.host-marker').textContent));
      const host=await marker.boundingBox(), arena=await field.boundingBox();
      assert.ok(host.x>=arena.x && host.y>=arena.y && host.x+host.width<=arena.x+arena.width &&
        host.y+host.height<=arena.y+arena.height,'host cue must stay inside the field');
      assert.ok(await p.locator('[data-type=enemy]:disabled progress').first().isVisible(),'held enemy retains its health bar');
      await p.waitForFunction(()=>{
        const q=window.step16QA;
        return q.batPose.length>=2&&q.reverse&&q.walking&&q.strike&&q.rearFacing&&q.markStrike&&q.slow;
      });
    }
    if(tier===7) assert.equal(await p.evaluate(()=>window.step16QA.motion),false);
    await p.waitForFunction(()=>window.step16QA.hits>0);
    const width={1:136,2:196,4:88,5:192,6:112,7:176,8:196}[tier];
    if(width) await p.waitForFunction(({width,tier})=>window.step16QA.frames?.[width]>=(tier===7?1:2),{width,tier});
    if(tier===2||tier===8){
      const handle=await p.waitForFunction(()=>{
        const casts=[...window.step16QA.windCasts.values()];
        return casts.flatMap((cast,i)=>cast.visible&&casts[i+1]?.visible?[[cast,casts[i+1]]]:[])[0];
      });
      const casts=(await handle.jsonValue()).map(c=>[c.start,c.duration,c.visible]);
      await handle.dispose();
      assert.equal(casts[1][0]-casts[0][0],tier===2?4000:5500);
      assert.ok(casts.every(([,ms,visible])=>visible&&ms===(tier===2?1300:1450)));
    }
    await tap('#primary');
    const after=await field.screenshot({path:path.join(output,`${w}x${h}-step16-T${tier}.png`)});
    assert.ok(!before.equals(after) && palette(after)>100,`${w}x${h} T${tier} rendered frames`);
    const pausedAt=await p.evaluate(()=>window.step16QA.clock);
    await p.waitForTimeout(100);
    assert.equal(await p.evaluate(()=>window.step16QA.clock),pausedAt);
    if(tier===7) await p.emulateMedia({reducedMotion:'no-preference'});
  }
  // Real orders and offerings, including the ledger and charge, use the existing controls.
  await p.evaluate(()=>{window.step16QA.tier=0;});
  await tap('#levels button:nth-child(2)');
  await tap('#levels button:nth-child(1)');
  await tap('#cards button:nth-child(2)');
  await p.locator('#plot-list').selectOption('25');
  await tap('[data-action=order1]');
  assert.equal(await p.locator('#money').textContent(),'Workshop 42');
  await p.waitForFunction(()=>window.step16QA.frames?.[48]>=2);
  const field=p.locator('#field');
  const coin=await field.screenshot({path:path.join(output,`${w}x${h}-pixelfx-coin.png`)});
  assert.ok(palette(coin)>100);
  await tap('#levels button:nth-child(2)');
  await tap('#levels button:nth-child(1)');
  await tap('#cards button:nth-child(3)');
  await tap('[data-action=buy]');
  await p.locator('#plot-list').selectOption('16');
  await tap('[data-action=craft]');
  await p.locator('#plot-list').selectOption('25');
  await tap('[data-action=confirm]');
  await tap('[data-action=offer]');
  assert.equal(await p.locator('#shock').textContent(),'Shock 75%');
  assert.equal(await p.locator('#money').textContent(),'Workshop 12');
  await p.waitForFunction(()=>window.step16QA.frames?.[88]>=2);
  const gift=await field.screenshot({path:path.join(output,`${w}x${h}-pixelfx-offer.png`)});
  assert.ok(palette(gift)>100 && !gift.equals(coin));
  assert.ok(await p.evaluate(()=>window.step16Audio>0),'sound started from a user gesture');
  console.log(`${w}x${h}: eight themed attacks, pixel textures, bat wings, pickups, possession health, reduced motion, sound and pause`);
  await p.reload();
  await p.locator('#cards button').nth(2).waitFor();
}
async function castleCheck(p,touch,w,h,arm){
  const {castleEngine,historicalSource,relaxedCastleSource,replay,workshopCastlePlan,workshopCastleSequence,
    castleRelaxedCase}=require('./step16-castle-coverage.cjs');
  const [sequence,policy]=arm==='relaxed'?castleRelaxedCase:[workshopCastleSequence,workshopCastlePlan];
  const expected=replay(sequence,policy,castleEngine(arm));
  assert.equal(expected.state,'won');
  const storage=(await state(p))[0];
  if(arm==='relaxed'){
    for (const file of ['trial.html','trial.css','td.js','trial.js','trial-combat.js','trial-ui.js']){
      const source=historicalSource(file);
      await p.route(`**/${file}`,route=>route.fulfill({
        contentType:mime[path.extname(file)],body:file==='trial.js'?relaxedCastleSource(source):source
      }));
    }
    await p.reload();
  }
  await p.evaluate(()=>{
    const create=HauntedTrial.create;
    HauntedTrial.create=(...args)=>{
      const run=window.castleRun=create(...args), select=run.selectTargets;
      run.selectTargets=ids=>{
        const selected=select(ids);
        const boss=run.enemies.find(e=>e.kind==='boss'&&run.targetIds.has(e.id));
        if(boss) window.castleBossTargetAt=boss.progress;
        return selected;
      };
      return run;
    };
  });
  const tap=el=>touch?el.tap():el.click();
  const click=selector=>tap(p.locator(selector));
  const action=name=>click(`[data-action="${name}"]`);
  const plot=cell=>tap(p.locator(`[data-cell="${cell}"]`));
  async function pick(cell){
    const {selected,tier,there}=await p.evaluate(cell=>{
      const {value}=document.querySelector('#plot-list');
      return {selected:value===''?null:Number(value),tier:castleRun.board.get(Number(value))?.tier,
        there:castleRun.board.get(cell)?.tier};
    },cell);
    if(selected===cell) return;
    if(selected!==null && tier && tier===there){
      // Selecting a like-tier tower normally merges; a pending recycle lets us reselect without changing the board.
      await action('recycle');
      await plot(cell);
      await action('cancel');
    }else await plot(cell);
  }
  await click('#levels button:nth-child(2)');
  assert.equal(await p.locator('#money').textContent(),arm==='relaxed'?'Workshop 18':'Workshop 24');
  let phase=0;
  for(const [method,a,b] of expected.actions){
    if(method==='choose'){
      const label={defense:'Field',business:'Trade',ritual:'Rite'}[a];
      await tap(p.getByRole('button',{name:new RegExp(`^${label} ·`)}));
    } else if(method==='mark'){
      await plot(a);
    } else if(method==='place'){
      const prep=await p.evaluate(()=>{
        const {value}=document.querySelector('#plot-list');
        return {free:value!==''&&castleRun.open(Number(value)),selected:Number(value),
          anchor:[...castleRun.board.keys()].find(c=>castleRun.available(c)),size:castleRun.board.size};
      });
      if(prep.free && prep.selected!==a) await pick(prep.anchor);
      await action(b);
      if(!prep.free||prep.selected!==a) await plot(a);
      assert.deepEqual(await p.evaluate(cell=>[castleRun.board.has(cell),castleRun.board.size],a),
        [true,prep.size+1],`phase ${phase+1} deploy ${a}`);
    } else if(method==='merge'||method==='move'){
      await pick(a);
      await plot(b);
    } else if(method==='order'){
      await pick(b);
      await action(`order${a}`);
    } else if(method==='begin'){
      const snapshot=await p.evaluate(()=>({board:[...castleRun.board].map(([c,t])=>[c,t.tier]),
        coins:castleRun.coins,energy:castleRun.energy,paid:castleRun.paid,cap:castleRun.cap,supply:castleRun.queue.length}));
      assert.deepEqual(snapshot,expected.phases[phase],`phase ${phase+1} visible controls must reproduce the replay`);
      await click('#primary');
      assert.equal(await p.locator('#primary').textContent(),'Pause');
      if(++phase<3){
        await p.locator('#cards button').nth(2).waitFor({timeout:120000});
        console.log(`${w}x${h} ${arm}: Castle phase ${phase} finished`);
      }
    } else if(method==='selectBoss'){
      const boss=p.locator('.battle-target[data-type=enemy][data-kind=boss]');
      await boss.waitFor({timeout:120000});
      const max=await p.locator('#boss-hp').evaluate(e=>e.max);
      assert.equal(max,arm==='relaxed'?800:334);
      assert.match(await p.locator('#boss-text').innerText(),new RegExp(`/${max}$`));
      await p.waitForFunction(progress=>castleRun.enemies.some(e=>e.kind==='boss'&&e.progress>=progress),a);
      // Force only skips the stability check for a moving target; the pointer still hits the real button.
      await (touch?boss.tap({force:true}):boss.click({force:true}));
      await boss.and(p.locator('[aria-pressed=true]')).waitFor({timeout:2500});
      const at=await p.evaluate(()=>window.castleBossTargetAt);
      console.log(`${w}x${h} ${arm}: Castle Boss selected at path ${at.toFixed(2)}`);
      const screenshot=await p.locator('#field').screenshot({path:path.join(output,`${w}x${h}-${arm}-castle-boss.png`)});
      assert.ok(palette(screenshot)>120,'Castle Boss battlefield renders');
    } else {
      assert.fail(`Unhandled Castle replay action: ${method}`);
    }
  }
  await p.getByRole('button',{name:'Retry trial'}).waitFor({timeout:120000});
  if(arm==='relaxed') assert.match(await p.locator('#threat').textContent(),/Trial cleared.*Waves resolved 7/);
  else {
    assert.equal(await p.locator('#trial-result-title').textContent(),'Trial cleared');
    assert.match(await p.locator('#trial-summary').textContent(),/Waves resolved 7/);
  }
  const result=await p.evaluate(()=>({hp:castleRun.hp,boss:castleRun.bossHp,time:castleRun.time}));
  assert.equal(result.boss,0);
  assert.equal(result.hp,expected.hp);
  assert.deepEqual(await p.evaluate(()=>castleRun.ledger.map(({kind,delta,phase})=>[kind,delta,phase])),
    Array.from(expected.ledger,({kind,delta,phase})=>[kind,delta,phase]));
  assert.equal((await state(p))[0],storage);
  await p.screenshot({path:path.join(output,`${w}x${h}-${arm}-castle-clear.png`)});
  console.log(`${w}x${h} ${arm}: Castle won, W7, shopkeeper ${result.hp} HP, Boss ${result.boss}, ${result.time/1000}s`);
}
async function resultsCheck(p,touch){
  const press=el=>touch?el.tap():el.click();
  await p.evaluate(()=>{
    const create=HauntedTrial.create;
    HauntedTrial.create=(...args)=>(window.resultRun=create(...args));
  });
  const finish=async win=>assert.equal(await p.evaluate(win=>{
    const run=window.resultRun;
    if(win)run.cleared=run.spec.waves.length-1;
    run.choose('business');run.begin();
    if(!win)run.hp=0;
    for(let i=0;i<200&&run.state==='battle';i++){
      for(const enemy of run.enemies)enemy.hp=0;
      run.tick();
    }
    return run.state;
  },win),win?'won':'lost');
  await press(p.getByRole('button',{name:'Castle',exact:true}));
  await press(p.getByRole('button',{name:'Graveyard',exact:true}));
  await finish(true);
  const result=p.locator('#trial-result');
  const exit=result.getByRole('link',{name:'Back to menu'});
  await exit.waitFor({timeout:5000});
  assert.match(await result.locator('h2').textContent(),/Trial cleared/);
  assert.match(await result.locator('#trial-summary').textContent(),/Waves resolved 3/);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'trial-result-title');
  const fit=await exit.evaluate(el=>{
    const b=el.getBoundingClientRect();
    return {height:b.height,left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:innerWidth,viewport:innerHeight};
  });
  assert.ok(fit.height>=44&&fit.left>=0&&fit.right<=fit.width&&fit.top>=0&&fit.bottom<=fit.viewport,JSON.stringify(fit));
  await result.screenshot({path:path.join(output,`result-${p.viewportSize().width}.png`)});
  await press(result.getByRole('button',{name:'Next trial'}));
  assert.equal(await p.getByRole('button',{name:'Castle',exact:true}).getAttribute('aria-pressed'),'true');
  await finish(false);
  await result.waitFor();
  assert.match(await result.locator('h2').textContent(),/Trial failed/);
  assert.match(await result.locator('#trial-result-reason').textContent(),/keeper fell/);
  assert.equal(await result.getByRole('button',{name:'Next trial'}).isVisible(),false);
  await press(result.getByRole('button',{name:'Retry trial'}));
  assert.equal(await result.isVisible(),false);
  assert.deepEqual((await state(p)).slice(1),['Workshop 12','Phase 1 · Wave 1/7','HP 10/10']);
  await finish(false);
  await result.waitFor();
  if(touch){
    await press(p.locator('#language'));
    assert.ok(await result.getByRole('link',{name:'返回菜单'}).isVisible());
    await press(p.locator('#language'));
    await exit.tap();
  }else{
    await exit.focus();await p.keyboard.press('Enter');
  }
  await p.waitForURL('**/classic.html');
  await p.locator('#mode-menu').waitFor();
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const issues=[];
  try {
    if (!process.env.TRIAL_ANIMATION_ONLY && !process.env.TRIAL_STEP16_ONLY && !process.env.TRIAL_CASTLE_ONLY && !process.env.TRIAL_RESULTS_ONLY && !process.env.TRIAL_RESIDENTS_ONLY)
      await portraitFallback(browser,base,issues);
    if (process.env.TRIAL_PORTRAIT_ONLY){assert.deepEqual(issues,[]); return;}
    const records=[];
    for (const [w,h,fixture] of [[1366,768,low],[844,390,high],[568,320,high]]){
      if(process.env.TRIAL_RESIDENTS_ONLY && w===568) continue;
      if(process.env.TRIAL_CASTLE_ONLY && w!==Number(process.env.TRIAL_CASTLE_WIDTH||1366)) continue;
      const touch=w<=900;
      const context=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch});
      const p=await context.newPage();
      p.on('pageerror',e=>issues.push(e.message));
      p.on('console',msg=>{if(msg.type()==='error')issues.push(`${msg.text()} ${msg.location().url}`);});
      await p.addInitScript(value=>{
        const key='haunted-shop-save-rebuild-v2';
        if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(value));
      },fixture);
      await p.goto(base+'/trial.html');
      await p.locator('#cards button').first().waitFor();
      assert.equal(new URL(p.url()).pathname,'/trial.html');
      assert.equal(await p.getByRole('link',{name:'Classic game'}).getAttribute('href'),'classic.html');
      const storage=(await state(p))[0];
      if(process.env.TRIAL_RESIDENTS_ONLY){
        await residentCheck(p,touch,w,h);
        assert.equal((await state(p))[0],storage);
        await context.close();
        continue;
      }
      if(process.env.TRIAL_RESULTS_ONLY){
        await resultsCheck(p,touch);
        assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),storage);
        console.log(`${w}x${h}: trial victory, defeat, next trial, replay and menu`);
        await context.close();
        continue;
      }
      if(process.env.TRIAL_CASTLE_ONLY){
        await castleCheck(p,touch,w,h,process.env.TRIAL_CASTLE_ECONOMY||'fixed');
        await context.close();
        continue;
      }
      if(process.env.TRIAL_STEP16_ONLY){
        await combatCheck(p,touch,w,h);
        assert.equal((await state(p))[0],storage);
        await context.close();
        continue;
      }
      if (w!==568) await actorCheck(p,touch,w,h);
      if (process.env.TRIAL_ANIMATION_ONLY){
        await context.close();
        if (w===844) break;
        continue;
      }
      const click=sel=>touch ? p.locator(sel).tap() : p.locator(sel).click();
      // The purchase flow uses the list so a roaming resident cannot cover the target plot.
      const plot=cell=>p.locator('#plot-list').selectOption(String(cell));
      assert.equal(await p.locator('#cards button').count(),3);
      for(const [i,tab] of ['Graveyard','Castle','Highway'].entries()){
        await click(`#levels button:nth-child(${i+1})`);
        const field=p.locator('#field');
        const canvas=await field.screenshot({path:path.join(output,`${w}x${h}-${tab}.png`)});
        assert.ok(palette(canvas)>120,`${w} ${tab}: map unexpectedly blank (${palette(canvas)}); ${issues.join('; ')}`);
        assert.ok(await p.evaluate(()=>{
          const b=document.querySelector('#field').getBoundingClientRect();
          return document.documentElement.scrollWidth===innerWidth &&
            [...document.querySelectorAll('.plot')].every(e=>{
              const r=e.getBoundingClientRect();return r.left>=b.left && r.right<=b.right && r.top>=b.top && r.bottom<=b.bottom;
            }) && document.querySelector('#primary').getBoundingClientRect().height>=44;
        }),`${w} ${tab}: layout`);
      }
      if (w!==568){
        await displayAndTargets(p,context,touch);
        await click('#levels button:nth-child(1)');
        await cameraCheck(p,context,touch);
        console.log(`${w}x${h}: camera pan, zoom, orbit, reset and tap isolation`);
        for(const [i,waves] of [[1,3],[2,7],[3,6]]){
          if (i===1) await click('#levels button:nth-child(3)');
          await click(`#levels button:nth-child(${i})`);
          await click('#cards button:nth-child(2)');
          await click('#primary');
          assert.equal(await p.locator('#primary').textContent(),'Pause');
          assert.equal(await p.locator('#wave').textContent(),`Phase 1 · Wave 1/${waves}`);
          await p.waitForFunction(start=>document.querySelector('#clock').textContent!==start,i===3?'2:00':'0:00');
          await click('#view-in');
          assert.equal(await p.locator('#primary').textContent(),'Pause');
          await click('#view-reset');
        }
      }
      if(process.env.TRIAL_CAMERA_ONLY){
        await context.close();
        if(w===844)break;
        continue;
      }
      await click('#levels button:nth-child(1)');
      await click('#cards button:nth-child(2)');
      assert.equal(await p.locator('#cards button').count(),1);
      assert.equal(await p.locator('[data-action="free"]').count(),0);
      assert.equal(await p.locator('#money').textContent(),'Workshop 24');
      await click('[data-action="buy"]'); await plot(16);
      assert.equal(await p.locator('#money').textContent(),'Workshop 12');
      await click('[data-action="buy"]'); await plot(40);
      assert.equal(await p.locator('#money').textContent(),'Workshop 0');
      assert.ok(await p.locator('[data-action="buy"]').isDisabled());
      await plot(16);
      await click('[data-action="order1"]');
      assert.equal(await p.locator('#money').textContent(),'Workshop 18');
      assert.ok(await p.locator('[data-action="buy"]').isDisabled());
      await plot(40); await plot(15);
      assert.match(await p.locator('#selection').textContent(),/T2/);
      // Rebuy is capped; deploy the remaining towers at the start of the next phase.
      records.push((await state(p)).slice(1));
      await click('#primary');
      const setup=await p.locator('#field').screenshot();
      await p.waitForTimeout(1300);
      await click('#primary');
      assert.equal(await p.locator('#primary').textContent(),'Resume');
      const paused=await p.locator('#clock').textContent();
      await p.waitForTimeout(1300);
      assert.equal(await p.locator('#clock').textContent(),paused);
      assert.notDeepEqual(await p.locator('#field').screenshot(),setup);
      if (w===844) {
        await click('#language');
        assert.equal(await p.locator('#primary').textContent(),'继续');
        await p.setViewportSize({width:h,height:w});
        await p.getByRole('dialog',{name:'请旋转手机'}).waitFor();
        await p.setViewportSize({width:w,height:h});
        await click('#language');
      }
      if (w!==568){
        await click('#primary');
        await p.locator('#cards button').nth(2).waitFor({timeout:30000});
        assert.match(await p.locator('#wave').textContent(),/Phase 2/);
        await click('#ledger summary');
        assert.equal(await p.locator('#ledger-items li').filter({hasText:'Opening grant +24'}).count(),1);
        assert.equal(await p.locator('#ledger-items li').filter({hasText:'Phase supplies +12'}).count(),1);
        assert.ok(await p.locator('#ledger-items li').filter({hasText:'Raider bounty +5'}).count()>0);
        await click('#ledger summary');
      }
      if (w!==568){
        for(const [phase,plots] of [[2,[16,22]],[3,[5,11]]]){
          await click('#cards button:nth-child(2)');
          for(const cell of plots){
            await click('[data-action="buy"]'); await plot(cell);
          }
          await click('#primary');
          if (phase===2) await p.locator('#cards button').nth(2).waitFor({timeout:30000});
        }
        await p.getByRole('button',{name:'Retry trial'}).waitFor({timeout:60000});
        assert.match(await p.locator('#trial-result-title').textContent(),/Trial cleared/);
        assert.match(await p.locator('#trial-summary').textContent(),/Waves resolved 3/);
      }
      assert.equal((await state(p))[0],storage);
      await p.reload();
      await p.locator('#cards button').nth(2).waitFor();
      assert.deepEqual((await state(p)).slice(1),['Workshop 24','Phase 1 · Wave 1/3','HP 10/10']);
      assert.equal((await state(p))[0],storage);
      if (w===844){
        await click('#cards button:nth-child(3)');
        await click('[data-action="buy"]'); await plot(16);
        await click('[data-action="craft"]'); await plot(25);
        await click('[data-action="confirm"]');
        await click('[data-action="offer"]');
        assert.equal(await p.locator('#shock').textContent(),'Shock 75%');
        assert.equal(await p.locator('#money').textContent(),'Workshop 12');
      }
      console.log(`${w}x${h}: 3 rendered maps, taps, order, buy, merge, pause, save parity${w===844?', rotation and Chinese':''}`);
      await context.close();
    }
    records.forEach(record=>assert.deepEqual(record,records[0]));
    assert.deepEqual(issues,[]);
    console.log(`Zero browser errors; screenshots: ${output}`);
  } finally {
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{
  server.close();
  server.closeAllConnections();
});
