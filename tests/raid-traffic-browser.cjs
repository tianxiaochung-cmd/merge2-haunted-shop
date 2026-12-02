const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {PNG}=require(process.env.PNG_MODULE||'pngjs');

const output=fs.mkdtempSync(path.join(os.tmpdir(),'haunted-raid-traffic-'));
const root=path.join(__dirname,'..');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/favicon.ico')return res.writeHead(204).end();
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(`${root}${path.sep}`)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
  const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
    '.png':'image/png','.wav':'audio/wav','.ogg':'audio/ogg','.ttf':'font/ttf','.svg':'image/svg+xml'};
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

// Inspect the scene actually being rendered, independently of the queue algorithm.
function observe(units,map,road,time){
  const qa=window.raidQA, live=[], ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
  for(const [unit,model] of units){
    if(!model.visible)continue;
    const {x,z}=model.position;
    ray.set(new THREE.Vector3(x,1,z),down);
    if(!ray.intersectObject(road,false).length)qa.offRoad++;
    const offset=Math.hypot(x-unit.c+(map.width-1)/2,z-unit.r+(map.height-1)/2);
    qa.maxLag=Math.max(qa.maxLag,offset);
    const old=qa.progress.get(unit.id);
    if(old){
      if(unit.progress<old.progress-1e-8)qa.backwards++;
      qa.maxPause=Math.max(qa.maxPause,time-old.changed);
    }
    if(!old||unit.progress>old.progress+1e-5)qa.progress.set(unit.id,{progress:unit.progress,changed:time});
    if(!qa.spawn.has(unit.id))qa.spawn.set(unit.id,time);
    live.push({unit,x,z});
  }
  live.sort((a,b)=>a.unit.id-b.unit.id);
  for(let i=1;i<live.length;i++){
    const a=live[i-1],b=live[i];
    if(a.unit.progress<=b.unit.progress)qa.passed++;
    const spacing=Math.hypot(a.x-b.x,a.z-b.z);
    qa.minSpacing=Math.min(qa.minSpacing,spacing);
  }
  for(const id of qa.spawn.keys())if(!qa.crossed.has(id)&&!live.some(({unit})=>unit.id===id))
    qa.crossed.set(id,time-qa.spawn.get(id));
  qa.wave=time;
}

async function prepare(page,mode,touch,base){
  await page.goto(`${base}/${mode}.html`);
  const tap=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  await page.waitForFunction(()=>window.HauntedDefense&&window.THREE&&
    (document.querySelector('#cards button')||!document.querySelector('#mode-endless')?.disabled&&window.actorFrames?.customer));
  await page.evaluate(source=>{
    window.observeTraffic=(0,eval)(source);
    window.raidQA={offRoad:0,backwards:0,passed:0,maxLag:0,maxPause:0,minSpacing:Infinity,
      progress:new Map(),spawn:new Map(),crossed:new Map()};
  },`(${observe})`);
  if(mode==='classic'){
    await tap('#mode-endless');
    if(await page.locator('#decree-overlay').isVisible())await tap('.decree-card:first-child');
    await page.locator('#map-veil').waitFor({state:'hidden'});
    await page.evaluate(()=>{
      resetRaid(Infinity);itemGroup.clear();board=newBoard();
      startRaidWave();
      const start=battleTime,draw=drawBattle, road=scenery.getObjectByName('Battle path');
      drawBattle=alpha=>{
        draw(alpha);
        if(raidQA.done)return;
        window.observeTraffic(raidImps.map(e=>[e,e.actor]),battleMap,road,battleTime-start);
        if(!raid)raidQA.done=true;
      };
    });
  }else{
    await page.evaluate(()=>{
      const rigs=[], make=TrialActors.create,create=HauntedTrial.create,effects=TrialEffects.create;
      TrialActors.create=kind=>{const rig=make(kind);rigs.push(rig);return rig;};
      HauntedTrial.create=level=>{
        rigs.length=0;
        const run=create(level);run.board.clear();
        return run;
      };
      TrialEffects.create=(...args)=>{
        const fx=effects(...args),draw=fx.draw,group=args[0],road=group.getObjectByName('Battle path'), ids=new Map();
        fx.draw=(run,...tail)=>{
          draw(run,...tail);
          if(!run.wave||raidQA.done)return;
          const raiders=rigs.filter(r=>r.model.parent===group&&!r.model.getObjectByName('Friendly resident badge'));
          const waiting=raiders.filter(r=>![...ids.values()].includes(r));
          const units=run.enemies.slice().sort((a,b)=>a.id-b.id);
          for(const e of units)if(!ids.has(e.id))ids.set(e.id,waiting.shift());
          window.observeTraffic(units.map(e=>[e,ids.get(e.id).model]),run.map,road,run.time/1000);
          if(run.cleared===1)raidQA.done=true;
        };
        return fx;
      };
    });
    await tap('#levels button:nth-child(2)');
    await tap('#cards button:has-text("Opening order")');
    await tap('#primary');
  }
}

async function fullWave(browser,base,mode,width,height){
  const touch=width<900;
  const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch});
  const page=await context.newPage(),errors=[];
  try{
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
    await prepare(page,mode,touch,base);
    const field=page.locator(mode==='classic'?'#canvas-wrapper':'#field');
    for(const seconds of [2,8,14,20,'done']){
      await page.waitForFunction(s=>s==='done'?raidQA.done:raidQA.wave>=s,seconds,{timeout:45000});
      const file=path.join(output,`${mode}-${width}x${height}-${seconds}.png`);
      const png=PNG.sync.read(await field.screenshot({path:file}));
      const colors=new Set();
      for(let i=0;i<png.data.length;i+=160)
        colors.add((png.data[i]>>3)*1024+(png.data[i+1]>>3)*32+(png.data[i+2]>>3));
      assert.ok(colors.size>50,'canvas was blank');
    }
    const result=await page.evaluate(()=>{
      const {offRoad,backwards,passed,maxLag,maxPause,minSpacing,spawn,crossed,wave}=raidQA;
      return {offRoad,backwards,passed,maxLag,maxPause,minSpacing,spawned:spawn.size,
        crossed:[...crossed.values()],wave};
    });
    console.log(`${mode} ${width}x${height}: ${JSON.stringify(result)}`);
    assert.deepEqual(errors,[]);
    assert.equal(result.spawned,5);
    assert.equal(result.crossed.length,5);
    assert.equal(result.offRoad+result.backwards+result.passed,0);
    assert.ok(result.minSpacing>=.545&&result.maxLag<.20&&result.maxPause<.25);
    assert.ok(result.crossed.every(time=>time>=18&&time<=25));
  }finally{await context.close();}
}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    for(const mode of process.env.TRAFFIC_MODE?[process.env.TRAFFIC_MODE]:['classic','trial'])
      await Promise.all([[1440,900],[844,390]].map(([w,h])=>fullWave(browser,base,mode,w,h)));
    console.log(`Zero browser errors; wave screenshots: ${output}`);
  }finally{await browser?.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
