const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {PNG}=require(process.env.PNG_MODULE||'pngjs');

const root=path.join(__dirname,'..');
const output=fs.mkdtempSync(path.join(os.tmpdir(),'haunted-rebuild-'));
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png',
  '.svg':'image/svg+xml','.wav':'audio/wav','.ogg':'audio/ogg','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{
  const location=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(location==='/favicon.ico')return res.writeHead(204).end();
  const file=path.resolve(root,'.'+location);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const legacy={coins:211,board:[{r:1,c:1,tier:1},{r:1,c:2,tier:1},{r:0,c:5,tier:2}],
  shelf:[2,null,null,null],shelfSize:4,lockedCells:[],heroHp:8,heroEnergy:25,
  canRushWave:true,battleMapId:0,levels:{unlocked:16,stars:{1:3}},blitzBest:320};
const stage=Number(process.env.REBUILD_STAGE||4);
const canvasSelector='#canvas-wrapper canvas';
const boardPoint=(p,r,c,item)=>p.evaluate(([r,c,item])=>{
  const v=cellPos(r,c);
  if(item)v.y+=itemH(board[r][c].tier)/2;
  return screenPoint(v);
},[r,c,item]);

function palette(buffer){
  const {data}=PNG.sync.read(buffer),colors=new Set();
  for(let i=0;i<data.length;i+=44)colors.add((data[i]>>3)*1024+(data[i+1]>>3)*32+(data[i+2]>>3));
  return colors.size;
}
function changedPixels(before,after,x,y,radius){
  let count=0;
  for(let row=Math.max(0,y-radius);row<Math.min(before.height,y+radius);row++)
    for(let col=Math.max(0,x-radius);col<Math.min(before.width,x+radius);col++){
      const i=(row*before.width+col)*4;
      if(Math.abs(before.data[i]-after.data[i])+Math.abs(before.data[i+1]-after.data[i+1])+
        Math.abs(before.data[i+2]-after.data[i+2])>18)count++;
    }
  return count;
}
async function frame(p){
  const points=await p.evaluate(()=>tileMeshes.flatMap(tile=>[-1,1].flatMap(x=>[-1,1].map(z=>{
    const v=tile.position.clone().add(new THREE.Vector3(x*TILE_SIZE/2,0,z*TILE_SIZE/2)).project(camera);
    return Math.max(Math.abs(v.x),Math.abs(v.y));
  }))));
  assert.ok(Math.max(...points)<1,`tile clipping: ${Math.max(...points)}`);
}
async function houseFrame(p){
  assert.ok(await p.evaluate(()=>{
    const bounds=new THREE.Box3().setFromObject(scenery.getObjectByName('Monster house'));
    return [bounds.min.x,bounds.max.x].every(x=>[bounds.min.y,bounds.max.y].every(y=>
      [bounds.min.z,bounds.max.z].every(z=>{
        const v=new THREE.Vector3(x,y,z).project(camera);
        return Math.max(Math.abs(v.x),Math.abs(v.y))<1;
      })));
  }),'monster house clipped');
}
async function walkFromHouse(p){
  const proof=await p.evaluate(()=>{
    resetRaid(Infinity);
    startRaidWave();
    raid.batches[0]=['imp','flying','boss'];
    spawnRaidBatch({cadence:1});
    raid.batches.length=1;
    const reduced=reducedMotion.matches, seen=new Map();
    const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),road=scenery.getObjectByName('Battle path');
    for(let i=0;i<60;i++){
      tickRaid(.05,combatNow,false);drawBattle();
      for(const imp of raidImps){
        const samples=seen.get(imp.kind)||{kind:imp.kind,walk:false,active:false,dirt:true};
        const visible=imp.actor.visible;
        if(visible){
          const {x,z}=imp.actor.position;
          ray.set(new THREE.Vector3(x,1,z),down);
          samples.dirt&&=ray.intersectObject(road,false).length>0;
          samples.walk||=imp.progress < -battleMap.leadIn && !activeEnemy(imp);
          samples.active||=activeEnemy(imp);
        }
        seen.set(imp.kind,samples);
      }
    }
    updateRaidHud();
    const bossBar=!bossHud.hidden&&document.getElementById('boss-health').value===800;
    const clean=!document.querySelector('.arrival-shadow,#raid-portal');
    resetRaid(Infinity);
    return {cases:[...seen.values()],reduced,bossBar,clean};
  });
  assert.ok(proof.bossBar&&proof.clean,JSON.stringify(proof));
  assert.deepEqual(proof.cases.map(item=>item.kind),['imp','flying','boss']);
  for(const item of proof.cases){
    assert.ok(item.active&&item.dirt,JSON.stringify(item));
    assert.equal(item.walk,!proof.reduced);
  }
}
async function seeded(p,fn){
  await p.evaluate(()=>{window.qaRandom=Math.random;Math.random=()=>0.01;});
  try{return await fn();}finally{await p.evaluate(()=>{Math.random=window.qaRandom;});}
}
async function startLevel(p,id){
  await p.locator('#mode-levels').click();
  await p.locator(`[data-level="${id}"]`).click();
  await p.locator('#challenge-actions .btn-primary').click();
}
async function waitDialogClosed(p,selector){
  await p.locator(selector).waitFor({state:'hidden'});
}
async function mergePair(p){
  await waitDialogClosed(p,'#challenge-overlay');
  await p.locator('#map-veil').waitFor({state:'hidden'});
  await p.waitForFunction(()=>Math.abs(camRadius-camTargetRadius)<.04);
  const items=await p.evaluate(()=>boardPieces().filter(x=>x.tier===1).slice(0,2));
  assert.equal(items.length,2);
  const before=await p.evaluate(()=>boardPieces().length);
  for(const {r,c} of items){
    const v=await boardPoint(p,r,c,true);
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName,v),'CANVAS',JSON.stringify({r,c,v}));
    await p.mouse.click(v.x,v.y);
  }
  await p.waitForFunction(n=>!mergeInProgress&&boardPieces().length===n,before-1,{timeout:5000});
}

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    const errors=[];
    async function open(viewport,save=legacy,isMobile=false,deviceScaleFactor=1){
      const context=await browser.newContext({viewport,isMobile,hasTouch:isMobile,deviceScaleFactor});
      const p=await context.newPage();
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      p.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
      if(save)await p.addInitScript(data=>{
        if(localStorage.getItem('haunted-shop-save-v1')===null)localStorage.setItem('haunted-shop-save-v1',JSON.stringify(data));
      },save);
      await p.goto(`http://127.0.0.1:${server.address().port}/classic.html`);
      await p.waitForFunction(()=>!document.querySelector('#mode-endless').disabled||document.querySelector('.board-fallback'));
      assert.deepEqual(errors,[]);
      return p;
    }
    async function endless(p){
      await p.locator('#mode-endless').click();
      if(await p.locator('#decree-overlay').isVisible()){
        await p.locator('.decree-card').first().click();
        await waitDialogClosed(p,'#decree-overlay');
      }
      await p.locator(canvasSelector).waitFor();
    }
    async function useBaseline(p,ref){
      if(!ref)return;
      for(const file of ['td.js','battle-scenery.js','game.js','trial-actors.js','trial-combat.js']){
        const body=require('node:child_process').execFileSync('git',['show',`${ref}:${file}`],{cwd:root,encoding:'utf8'});
        await p.route(`**/${file}`,route=>route.fulfill({contentType:'text/javascript',body}));
      }
      await p.reload();await p.waitForFunction(()=>window.actorFrames?.customer&&window.renderer);
    }
    if(process.env.CLASSIC_PACE_ONLY){
      for(const ref of ['4d7c61f',null]){
        const p=await open({width:1366,height:768});
        await useBaseline(p,ref);
        await p.emulateMedia({reducedMotion:'reduce'});await endless(p);
        const records=await p.evaluate(()=>{
          const rows=[],original=reachShop,round=n=>Number(n.toFixed(2));
          try{
            for(const map of TD.classicMaps)for(const wave of [1,2,3,4]){
              resetRaid(Infinity);itemGroup.clear();hero.hp=1000;
              battleMap=map;board=newBoard();raidWave=wave-1;loadStructures();enterBoard();startRaidWave();
              const start=battleTime,entered=new Map(),crossed=[],simul=[];
              let current=0,longestGap=0,gap=0;
              reachShop=e=>{crossed.push([e.kind,battleTime-entered.get(e.id)]);original(e);};
              for(let i=0;raid&&i<2400;i++){
                tickRaid(.05,combatNow,false);
                current=0;
                for(const e of raidImps)if(e.progress>=0){
                  if(!entered.has(e.id))entered.set(e.id,battleTime);
                  current++;
                }
                if(current){simul.push(current);longestGap=Math.max(longestGap,gap);gap=0;}
                else if(entered.size)gap+=.05;
              }
              const range=list=>[round(Math.min(...list)),round(Math.max(...list))];
              rows.push({id:map.id,wave,route:map.path.length,count:crossed.length,
                imp:range(crossed.filter(([k])=>k==='imp').map(([,s])=>s)),all:range(crossed.map(([,s])=>s)),
                mean:round(simul.reduce((a,b)=>a+b,0)/simul.length),peak:Math.max(...simul),
                gap:round(longestGap),duration:round(battleTime-start)});
            }
          }finally{reachShop=original;}
          return rows;
        });
        assert.equal(records.length,48);
        assert.ok(records.every(r=>r.count>=5&&r.gap===0));
        if(!ref)assert.ok(records.every(r=>r.imp[0]>=18&&r.imp[1]<=24),JSON.stringify(records));
        for(const wave of [1,2,3,4]){
          const data=records.filter(r=>r.wave===wave);
          const span=values=>[Math.min(...values),Math.max(...values)];
          console.log(`${ref||'new'} W${wave}: ${JSON.stringify({imp:span(data.flatMap(r=>r.imp)),
            all:span(data.flatMap(r=>r.all)),mean:span(data.map(r=>r.mean)),peak:span(data.map(r=>r.peak)),
            duration:span(data.map(r=>r.duration)),gap:span(data.map(r=>r.gap))})}`);
        }
        await p.context().close();
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(process.env.CLASSIC_RESIDENTS_ONLY){
      for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]){
        const p=await open({width,height},{...legacy,board:[]},mobile);
        await p.emulateMedia({reducedMotion:'reduce'});await endless(p);
        const kind=await p.evaluate(()=>{
          resetRaid(Infinity);
          const npc=residents[0], advance=tickRaid;
          tickRaid=()=>{};
          window.residentQA={npc,advance,clock:()=>battleTime};
          const offset=cell=>plotPos(cell).distanceTo(npc.actor.position);
          const cell=freePlots().filter(cell=>offset(cell)>.85).reduce((a,b)=>offset(b)<offset(a)?b:a);
          placeItemMesh(rowOf(cell),colOf(cell),8,false);drawBattle();
          return npc.kind;
        });
        const press=async kind=>{
          const target=p.locator(`.build-target[data-kind="${kind}"]`).first();
          await target.waitFor();
          const spot=await p.evaluate(()=>{
            const {npc}=residentQA;
            const pos=screenPoint(npc.hit.getWorldPosition(new THREE.Vector3()));
            const event={clientX:pos.x,clientY:pos.y,pointerType:'mouse'};
            pointRay(event);
            return {x:pos.x,y:pos.y,front:document.elementFromPoint(pos.x,pos.y)?.tagName,
              hit:targetUnderPointer(event,null)?.kind};
          });
          assert.deepEqual([spot.front,spot.hit],['CANVAS',kind],JSON.stringify(spot));
          if(mobile)await p.touchscreen.tap(spot.x,spot.y);else await p.mouse.click(spot.x,spot.y);
          await p.locator(`.build-target[data-kind="${kind}"][aria-pressed="true"]`).waitFor();
        };
        await press(kind);
        const death=await p.evaluate(()=>{
          const {npc,advance}=residentQA;
          for(let n=0;n<80&&npc.hp;n++)advance(.05,combatNow,false);
          drawBattle();
          return {hp:npc.hp,hidden:npc.button.hidden,model:npc.actor.visible,clock:battleTime,due:npc.respawnAt};
        });
        assert.deepEqual([death.hp,death.hidden,death.model],[0,true,false]);
        assert.equal(Math.round((death.due-death.clock)*1000),45000);
        const timing=await p.evaluate(()=>{
          const {npc,advance}=residentQA,start=battleTime;
          hero.hp=1000;raidWave=0;startRaidWave();
          const waveBoundary=npc.hp;
          for(let n=0;n<899;n++)advance(.05,combatNow,false);
          drawBattle();
          const before=[Math.round((battleTime-start)*1000),npc.hp,npc.button.hidden,npc.actor.visible];
          const random=Math.random;Math.random=()=>0;
          try{advance(.05,combatNow,false);}finally{Math.random=random;}
          drawBattle();
          return {waveBoundary,before,after:[Math.round((battleTime-start)*1000),npc.hp,npc.button.hidden,npc.actor.visible],
            kind:npc.kind,full:npc.hp===npc.maxHp,life:npc.life};
        });
        assert.equal(timing.waveBoundary,0);
        assert.deepEqual(timing.before,[44950,0,true,false]);
        assert.deepEqual(timing.after,[45000,timing.after[1],false,true]);
        assert.ok(timing.full&&timing.after[1]>0&&timing.life===1);
        assert.notEqual(timing.kind,kind);
        await press(timing.kind);
        const screenshot=await p.locator(canvasSelector).screenshot({path:path.join(output,`resident-${width}.png`)});
        assert.ok(palette(screenshot)>45);
        await p.context().close();
        console.log(`${width}x${height}: classic tower killed ${kind}; ${timing.kind} is visible and selectable at 45.00s`);
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(process.env.CLASSIC_MAP_SPACE_ONLY){
      const baseline=process.env.MAP_BASELINE;
      for(const [width,height,mobile] of [[1440,900,false],[844,390,true]]){
        const p=await open({width,height},legacy,mobile);
        await useBaseline(p,baseline);
        await p.emulateMedia({reducedMotion:'reduce'});
        await endless(p);
        const records=[];
        for(let id=0;id<12;id++){
          const metrics=await p.evaluate(id=>{
            resetRaid(Infinity);itemGroup.clear();
            battleMap=TD.classicMaps[id];board=newBoard();loadStructures();enterBoard();
            const terrain=scenery.getObjectByName('Terrain island'),ribbon=scenery.getObjectByName('Battle path');
            const island=new THREE.Box3().setFromObject(terrain),road=new THREE.Box3().setFromObject(ribbon);
            const ratio=['x','z'].map(d=>(road.max[d]-road.min[d])/(island.max[d]-island.min[d]));
            const ray=new THREE.Raycaster(),origin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0);
            const hits=(mesh,x,z)=>{ray.set(origin.set(x,2,z),down);return ray.intersectObject(mesh,false).length>0;};
            const sill=entranceProp(),start=plotPos(battleMap.path[0]);
            const samples=Array.from({length:33},(_,i)=>sill.clone().lerp(start,i/32));
            const pathClear=samples.every(pos=>hits(ribbon,pos.x,pos.z));
            const landmarks=scenery.userData.landmarks||[], routes=TD.residentRoutes?.(battleMap);
            const covered=(x,z)=>{
              if(hits(ribbon,x,z)||Math.hypot(x-sill.x,z-sill.z)<1.10)return true;
              const r=Math.round(z+(battleMap.height-1)/2),c=Math.round(x+(battleMap.width-1)/2);
              if(r>=0&&r<battleMap.height&&c>=0&&c<battleMap.width)return true;
              return landmarks.some(p=>Math.hypot(x-p.x,z-p.z)<.76);
            };
            const vacant=new Set();
            for(let z=Math.ceil(island.min.z);z<=island.max.z;z++)for(let x=Math.ceil(island.min.x);x<=island.max.x;x++)
              if(hits(terrain,x,z)&&!covered(x,z))vacant.add(`${x},${z}`);
            let gaps=0;
            for(const key of vacant){
              const [x,z]=key.split(',').map(Number);
              for(const [w,h] of [[2,3],[3,2]]){
                if(Array.from({length:w*h},(_,i)=>vacant.has(`${x+i%w},${z+Math.floor(i/w)}`)).every(Boolean))gaps++;
              }
            }
            const friends=residents.length===4&&residents.every(unit=>
              unit.actor.getObjectByName('Friendly resident badge')&&unit.rig.body.getObjectByProperty('isMesh',true)?.material.name==='Resident palette');
            const visited=new Set();
            let stays=true,firstOff=null;
            let roadBound=true,observed=0;
            if(routes){
              startRaidWave();
              for(let j=0;j<220;j++){
                tickRaid(.05,combatNow,false);drawBattle();
                for(const unit of residents){
                  const {x,z}=unit.actor.position;
                  const land=hits(terrain,x,z),dirt=hits(ribbon,x,z);
                  const safe=unit.actor.visible&&land&&!dirt;
                  if(!safe)firstOff??={x,z,j,land,dirt,visible:unit.actor.visible,at:[unit.at.r,unit.at.c]};
                  stays&&=safe;
                  visited.add(`${unit.slot}:${unit.at.r},${unit.at.c}`);
                }
                for(const unit of raidImps.filter(e=>e.actor.visible)){
                  const {x,z}=unit.actor.position;
                  roadBound&&=hits(ribbon,x,z);observed++;
                }
              }
            }
            return {id,path:battleMap.path.length,build:battleMap.build.length,sites:structures.length,ratio,pathClear,gaps,friends,stays,
              roadBound,observed,visited:visited.size,firstOff};
          },id);
          if(!baseline){
            assert.ok(metrics.ratio[0]>=.70&&metrics.ratio[1]>=.60&&metrics.pathClear&&metrics.gaps===0&&
              metrics.friends&&metrics.stays&&metrics.roadBound&&metrics.observed>200&&metrics.visited>=20,JSON.stringify(metrics));
            await houseFrame(p);await frame(p);
            if([0,1,9].includes(id)){
              const shot=await p.locator(canvasSelector).screenshot({path:path.join(output,`shore-${width}-${id}.png`)});
              assert.ok(palette(shot)>45);
            }
          }
          records.push(metrics);
        }
        await p.context().close();
        console.log(`${width}x${height} ${baseline||'shoreline'}: ${JSON.stringify(records)}`);
      }
      assert.deepEqual(errors,[]);
      console.log(`Classic 12-map matrix: zero errors; screenshots ${output}`);
      return;
    }
    if(process.env.CLASSIC_OPENING_ONLY){
      const {placement,summarize}=require('./opening-replay.cjs');
      const p=await open({width:1366,height:768});
      await p.emulateMedia({reducedMotion:'reduce'});
      await p.addInitScript(`window.openingPlacement=${placement.toString()}`);
      await p.reload();
      await p.waitForFunction(()=>actorFrames.customer&&renderer);
      const rows=await p.evaluate(()=>{
        const rows=[];
        for(let seed=0;seed<27;seed++){
          lastLevelMaps=[];
          let n=seed+1;
          Math.random=()=>((n=Math.imul(n,1664525)+1013904223|0)>>>0)/2**32;
          const rng=Math.random;
          Math.random=()=>seed%3/3+.05;
          startChallenge(1);
          Math.random=rng;
          finishMapTransition();
          while(workshop.balance>=WORKSHOP_PRICE&&freePlots().length){
            ensureTray();
            const reach=TrialCombat.rules[trayQueue[0]].reach;
            const cell=openingPlacement(seed,freePlots(),battleMap.path,reach,(cell,path,radius)=>
              path.reduce((n,q)=>n+Number(Math.hypot(rowOf(cell)-rowOf(q),colOf(cell)-colOf(q))<=radius),0));
            buyItem(cell);
          }
          for(let i=0;i<4000&&!run.done&&run.cleared===0;i++)stepCombat(50);
          rows.push({advanced:run.cleared===1&&hero.hp>0,perfect:hero.hp===10,hp:hero.hp,kills:hero.hp-5});
          backToModes();
        }
        return rows;
      });
      assert.deepEqual(errors,[]);
      console.log('Classic L1 W1:',summarize(rows));
      assert.equal(rows.filter(row=>row.advanced).length,27);
      return;
    }
    if(process.env.CLASSIC_REPLAY_ONLY){
      const p=await open({width:1366,height:768},null);
      await p.emulateMedia({reducedMotion:'reduce'});
      const rows=await p.evaluate(()=>{
        const results=[],random=Math.random,chooseMap=TD.chooseMap,roles=['lead','turn','finish'];
        for(const [name,level,map] of [['Graveyard',1,1],['Castle',16,9],['Highway',12,6]]){
          TD.chooseMap=(level,last,rng,maps)=>chooseMap(level,last,()=>(map%3+.1)/3,maps);
          const scores=[];
          for(const a of roles)for(const b of roles)for(const c of roles){
            const sequence=[a,b,c];
            const attempts=[];
            for(const plan of ['coverage','candle','denser','lanes','keep']){
            lastLevelMaps=[];
            let seed=Math.imul(1+roles.indexOf(a)*9+roles.indexOf(b)*3+roles.indexOf(c),2654435761);
            Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2**32;
            startChallenge(level);finishMapTransition();
            const coverage=(cell,tier,role)=>{
              const {path,high}=battleMap,range=TrialCombat.rules[tier].reach+(high.includes(cell)?.5:0);
              let result=0;
              for(let i=0;i<path.length-1;i+=.5){
                const {r,c}=TD.routePoint(battleMap,i);
                const gap=Math.hypot(rowOf(cell)-r,colOf(cell)-c);
                if(gap>range)continue;
                const d=i/(path.length-1);
                const weight=role==='lead'?1-d:role==='finish'?d:1-2*Math.abs(d-.5);
                result+=(1+.26*weight)*(plan==='denser'?1-.45*gap/range:1);
                if(plan==='lanes'&&[2,4,6].includes(tier)){
                  const ahead=TD.routePoint(battleMap,i+.5);
                  const offset=Math.min(Math.abs(rowOf(cell)-r),Math.abs(colOf(cell)-c));
                  if(tier===4&&offset<.7)result+=.8;
                  if(tier===2&&Math.abs((ahead.r-r)*(r-rowOf(cell))+(ahead.c-c)*(c-colOf(cell)))<.5)result+=.5;
                }
              }
              return result;
            };
            const deploy=()=>{
              const role=sequence[Math.min(2,Math.floor(run.cleared*3/TD.wavesFor(level)))];
              while(workshop.balance>=12&&run.moves>0&&freePlots().length){
                const tier=trayQueue[0];
                const site=freePlots().reduce((x,y)=>coverage(x,tier,role)>=coverage(y,tier,role)?x:y);
                buyItem(site);
              }
              for(let tier=plan==='candle'||plan==='lanes'?1:2;tier<7;tier++){
                if(plan==='keep')break;
                const pairs=boardPieces().filter(p=>p.tier===tier&&classicTower(plotIndex(p.r,p.c)))
                  .sort((x,y)=>coverage(plotIndex(y.r,y.c),tier+1,role)-coverage(plotIndex(x.r,x.c),tier+1,role));
                if(pairs.length<(tier===1?3:tier===3?3:2))continue;
                const [keep,spare]=[pairs[0],pairs.at(-1)];
                doMerge(spare.r,spare.c,keep.r,keep.c);
                for(let i=0;i<15&&mergeInProgress;i++)stepCombat(50);
                if(mergeInProgress)throw new Error('Merge did not finish in replay');
              }
            };
            let paid=-1;
            for(let i=0;i<20000&&!run.done;i++){
              if(!raid&&run.cleared!==paid){paid=run.cleared;deploy();}
              stepCombat(50);
            }
            const won=run.done&&hero.hp>0&&run.cleared===TD.wavesFor(level);
            attempts.push({plan,won,hp:hero.hp,waves:run.cleared});
            backToModes();
            if(won)break;
            }
            scores.push({sequence,attempts,...attempts.at(-1)});
          }
          results.push({name,level,map,scores});
        }
        TD.chooseMap=chooseMap;
        Math.random=random;
        return results;
      });
      assert.deepEqual(errors,[]);
      const counts=rows.map(({name,level,map,scores})=>{
        const won=scores.filter(row=>row.won).length;
        console.log(`${name} L${level} map ${map}: ${won}/27, HP ${Math.min(...scores.map(s=>s.hp))}-${Math.max(...scores.map(s=>s.hp))}`,
          won<27?scores.filter(row=>!row.won).map(({sequence,attempts})=>[sequence,attempts.map(row=>row.waves)]):'');
        return won;
      });
      assert.ok(counts[0]===27&&counts[1]>=6&&counts[2]===27,JSON.stringify(counts));
      await p.context().close();
      return;
    }
    if(process.env.CLASSIC_ECONOMY_ONLY){
      for(const [viewport,mobile] of [[{width:1366,height:768},false],[{width:390,height:844},true],[{width:320,height:568},true]]){
        const p=await open(viewport,{...legacy,coins:351,inventory:{rainbow:2}},mobile);
        const press=el=>mobile?el.tap():el.click();
        const cash=p.locator('#coin-count');
        const ledger=p.locator('#workshop-overlay');
        const balance=()=>p.evaluate(()=>[coins,JSON.parse(localStorage.getItem(SAVE_KEY)).coins]);
        await endless(p);
        assert.equal(await cash.textContent(),'48','a legacy wallet must not become the opening battle balance');
        assert.ok(await p.locator('#open-shop').isHidden());
        assert.ok(await p.locator('[data-tool="rainbow"]').isHidden());
        await p.evaluate(()=>{resetRaid(Infinity);decree=null;renderGhosts();});
        await press(p.locator('#coins-display'));
        assert.match(await p.locator('#workshop-ledger').innerText(),/Opening grant\s*\+48/);
        if(mobile)await press(p.locator('#workshop-close'));else await p.keyboard.press('Escape');
        await ledger.waitFor({state:'hidden'});
        assert.equal(await p.evaluate(()=>document.activeElement.id),'coins-display');
        const locked=p.locator('[data-lock-plot]').last();
        const lockKey=await locked.getAttribute('data-lock-plot');
        await p.evaluate(key=>document.querySelector(`[data-lock-plot="${key}"]`).click(),lockKey);
        assert.ok(await p.evaluate(key=>lockedCells.has(key),lockKey),'wallet wealth cannot unlock a plot');
        const before=await p.evaluate(()=>boardPieces().length);
        const plot=await p.evaluate(()=>freePlots()[0]);
        await p.evaluate(cell=>onTileClick(rowOf(cell),colOf(cell)),plot);
        assert.equal(await cash.textContent(),'36','an empty-plot purchase is not free');
        await press(p.locator('#btn-buy-item'));
        assert.equal(await cash.textContent(),'24');
        assert.equal(await p.evaluate(()=>boardPieces().length),before+2);
        await p.evaluate(()=>{
          const tierOne=boardPieces().find(piece=>piece.tier===1);
          ghosts[0]=Object.assign(ghosts[0],{state:'active',tier:1,isVIP:false});
          renderGhosts(0);selected={r:tierOne.r,c:tierOne.c};
        });
        await press(p.locator('#ghost-0'));
        assert.equal(await cash.textContent(),'30');
        // No per-wave cap: the third and fourth purchases of the same wave go through.
        await press(p.locator('#btn-buy-item'));
        await press(p.locator('#btn-buy-item'));
        assert.equal(await cash.textContent(),'6');
        assert.equal(await p.evaluate(()=>boardPieces().length),before+3,"serving used one piece; both extra buys landed");
        assert.ok(await p.locator('#btn-buy-item').isDisabled());
        await p.evaluate(()=>{
          const tierTwo=boardPieces().find(piece=>piece.tier===2);
          const cell=freePlots()[0],r=rowOf(cell),c=colOf(cell);
          placeItemMesh(r,c,2,false);doMerge(tierTwo.r,tierTwo.c,r,c);
        });
        await p.waitForFunction(()=>!mergeInProgress);
        assert.equal(await cash.textContent(),'6');
        await p.evaluate(()=>{
          hero.hp=8;hero.energy=0;preparedOffering=2;offerRemaining=0;renderOffering();
        });
        await press(p.locator('#td-offering'));
        assert.deepEqual(await p.evaluate(()=>[workshop.balance,hero.hp,hero.energy]),[6,9,20]);
        const bounties=await p.evaluate(()=>{
          startRaidWave();
          raid.batches=[['imp','flying','heavy','elite','boss']];spawnRaidBatch({cadence:1});
          const paid=[...raidImps].map(enemy=>{
            const before=workshop.balance;damageEnemy(enemy,enemy.hp);damageEnemy(enemy,1);
            return workshop.balance-before;
          });
          const npc=residents[0],before=workshop.balance,expected=npc.coins;
          damageResident(npc,npc.hp,npc.x,npc.z);
          const first=workshop.balance-before;
          battleTime=npc.respawnAt;tickResidents(0);drawBattle();
          const returned=npc.hp>0&&npc.actor.visible&&!npc.button.hidden;
          const after=workshop.balance;
          damageResident(npc,npc.hp,npc.x,npc.z);
          return {paid,first,expected,repeat:workshop.balance-after,returned};
        });
        assert.deepEqual(bounties,{...bounties,paid:[5,8,10,20,200],first:bounties.expected,repeat:0,returned:true});
        await p.evaluate(()=>endWave());
        const afterWave=await cash.textContent();
        await p.evaluate(()=>{
          endWave();
        });
        assert.equal(await cash.textContent(),afterWave);
        await press(p.locator('#coins-display'));
        assert.match(await ledger.innerText(),/Defense bonus\s*\+4[\s\S]*Wave supplies\s*\+12[\s\S]*Guest order\s*\+6[\s\S]*Piece purchase\s*-12/);
        await press(p.locator('#language-switch'));
        assert.match(await ledger.innerText(),/工坊账本/);
        await ledger.locator('#workshop-ledger').screenshot({path:path.join(output,`economy-${viewport.width}.png`)});
        await press(p.locator('#language-switch'));
        await press(p.locator('#workshop-close'));
        assert.deepEqual(await balance(),[351,351]);

        await p.reload();await endless(p);
        assert.equal(await cash.textContent(),afterWave,'continuing this Endless run restores the same ledger without a second grant');
        await press(p.locator('#btn-modes'));
        assert.equal(await cash.textContent(),'351');
        // The cosmetics shop is closed in this build: no entry button and the menu wallet is not clickable.
        assert.ok(await p.locator('#open-shop').isHidden());
        assert.ok(await p.locator('#coins-display').isDisabled());
        // Keep the rest of the flow on the same wallet state the old purchases produced.
        await p.evaluate(()=>{coins=1;shopState.owned.push('pumpkin');shopState.inventory.rainbow=(shopState.inventory.rainbow||0)+1;persistGame();updateCoinsUI();});
        assert.deepEqual(await balance(),[1,1]);

        await startLevel(p,1);
        await p.locator('#map-veil').waitFor({state:'hidden'});
        assert.equal(await cash.textContent(),'48');
        await press(p.locator('#btn-buy-item'));
        assert.equal(await cash.textContent(),'36','a low global balance cannot prevent a funded workshop purchase');
        await p.evaluate(()=>finishLevel());
        await press(p.locator('#challenge-actions').getByRole('button',{name:'Back to menu'}));
        await press(p.locator('#mode-blitz'));
        assert.equal(await cash.textContent(),'48');
        await press(p.locator('#btn-buy-item'));
        await p.evaluate(()=>{run.score=1234;tickChallenge(run.deadline);});
        assert.match(await p.locator('#challenge-dialog-content').innerText(),/1234/);
        assert.deepEqual(await p.evaluate(()=>[challengeProgress.levels.stars[1],challengeProgress.blitzBest,shopState.inventory.rainbow]),[3,1234,3]);
        assert.deepEqual(await balance(),[1,1]);
        await press(p.locator('#challenge-actions').getByRole('button',{name:'Play again'}));
        assert.equal(await cash.textContent(),'48');
        await press(p.locator('#btn-modes'));
        await endless(p);
        assert.equal(await cash.textContent(),afterWave,'a different mode cannot spend this Endless run’s coins');
        await p.evaluate(()=>{raidWave=5;hero.hp=1;startRaidWave();spawnRaidBatch({cadence:1});reachShop(raidImps[0]);});
        const bestBefore=await p.evaluate(()=>endlessBest);
        assert.deepEqual(await p.evaluate(()=>[workshop.balance,JSON.parse(localStorage.getItem(SAVE_KEY)).workshop.balance]),[0,0]);
        await press(p.locator('#btn-restart'));
        assert.equal(await cash.textContent(),'48');
        assert.deepEqual(await p.evaluate(()=>[raidWave,raidBosses,hero.hp,JSON.parse(localStorage.getItem(SAVE_KEY)).raidWave]),[0,0,10,0],
          'Play again starts Endless from wave 1');
        assert.match(await p.locator('#raid-wave').innerText(),/Wave 1\b/);
        assert.equal(await p.evaluate(()=>endlessBest),bestBefore,'best tier survives Play again');
        assert.deepEqual(await balance(),[1,1]);
        await p.context().close();
      }
      assert.deepEqual(errors,[]);
      console.log(`Classic workshop economy: save migration, purchases, funding, ledger, shop, independent results and replay; desktop/touch, zero browser errors (${output})`);
      return;
    }
    if(process.env.CLASSIC_RESULTS_ONLY){
      for(const [viewport,mobile] of [[{width:1366,height:768},false],[{width:390,height:844},true]]){
        const p=await open(viewport,{...legacy,heroHp:1},mobile);
        const press=el=>mobile?el.tap():el.click();
        const menu=async dialog=>{
          const exit=dialog.getByRole('button',{name:'Back to menu'});
          assert.ok(await exit.isVisible(),'result must offer a direct way back to the menu');
          if(mobile) await exit.tap();
          else {await exit.focus();await p.keyboard.press('Enter');}
          await p.locator('#mode-menu').waitFor();
          assert.equal(await p.evaluate(()=>document.activeElement.id),'mode-title');
        };
        await endless(p);
        await p.evaluate(()=>{
          startRaidWave();spawnRaidBatch({cadence:1});
          mergeInProgress=true;reachShop(raidImps[0]);
        });
        const endlessResult=p.getByRole('dialog',{name:'Game over'});
        await endlessResult.waitFor();
        assert.ok(await endlessResult.getByRole('button',{name:'Play again'}).isVisible());
        await menu(endlessResult);
        await endless(p);
        await press(endlessResult.getByRole('button',{name:'Play again'}));
        assert.equal(await p.evaluate(()=>hero.hp),10);
        if(await p.locator('#decree-overlay').isVisible())await press(p.locator('.decree-card').first());
        await press(p.locator('#btn-modes'));

        const challenge=p.locator('#challenge-overlay');
        for(const win of [true,false]){
          await press(p.locator('#mode-levels'));await press(p.locator('[data-level="1"]'));
          await press(challenge.getByRole('button',{name:'Start',exact:true}));
          await p.evaluate(win=>{finishMapTransition();finishLevel(win?undefined:'heroLost');},win);
          await challenge.waitFor();
          assert.match(await challenge.locator('h2').textContent(),win?/cleared/i:/failed/i);
          assert.ok(await challenge.getByRole('button',{name:win?'Play again':'Retry',exact:true}).isVisible());
          assert.ok(await challenge.getByRole('button',{name:'Back to menu'}).isVisible());
          if(win){
            assert.ok(await challenge.getByRole('button',{name:'Next level'}).isVisible());
            await press(challenge.getByRole('button',{name:'Level select'}));
            await p.locator('#level-menu').waitFor();
            await press(p.locator('#btn-modes'));
          }else await menu(challenge);
        }

        for(const loss of [false,true]){
          await press(p.locator('#mode-blitz'));
          await p.evaluate(loss=>{
            if(loss){hero.hp=1;startRaidWave();spawnRaidBatch({cadence:1});reachShop(raidImps[0]);}
            else {run.score=460;tickChallenge(run.deadline);}
          },loss);
          await challenge.waitFor();
          assert.match(await challenge.locator('h2').textContent(),/Blitz complete/i);
          assert.ok(await challenge.getByRole('button',{name:'Play again'}).isVisible());
          await menu(challenge);
        }
        await p.context().close();
      }
      assert.deepEqual(errors,[]);
      console.log('Classic results: Endless defeat during merge, both Level and Blitz outcomes, replay and menu; desktop/touch, zero browser errors');
      return;
    }
    if(process.env.CLASSIC_FIELD_ONLY){
      for(const [viewport,mobile] of [[{width:1366,height:768},false],[{width:390,height:844},true]]){
        const field=await open(viewport,{...legacy,board:[],coins:2000},mobile);
        await endless(field);
        await field.evaluate(()=>{resetRaid(Infinity);postWorkshop('workshopSupply',100);});
        assert.equal(await field.locator('#btn-unlock-cell').count(),0);
        const tapPoint=async({x,y})=>mobile?field.touchscreen.tap(x,y):field.mouse.click(x,y);
        const plot=await field.evaluate(()=>{
          var key=[...lockedCells].at(-1),[r,c]=key.split(',').map(Number);
          var pos=screenPoint(cellPos(r,c)),front=document.elementFromPoint(pos.x,pos.y);
          return {key,first:[...lockedCells][0],...pos,front:front?.outerHTML.slice(0,120),price:plotUnlockCost(plotIndex(r,c)),cash:workshop.balance};
        });
        assert.notEqual(plot.key,plot.first);
        await tapPoint(plot);
        assert.deepEqual(await field.evaluate(({key,first})=>[lockedCells.has(key),lockedCells.has(first),workshop.balance,coins],plot),
          [false,true,plot.cash-plot.price,2000],JSON.stringify(plot));
        const blocked=await field.evaluate(()=>{
          const site=structures.find(s=>s.kind==='rocks'),pos=screenPoint(plotPos(site.cell));
          const safe=freePlots().find(cell=>TD.distance(cell,site.cell,battleMap)<=3);
          placeItemMesh(rowOf(safe),colOf(safe),1,false);
          onItemClick(rowOf(safe),colOf(safe));drawBattle();
          const idle=rangeRing.visible;
          const tower=board[rowOf(safe)][colOf(safe)];
          tower.aim=site;drawBattle();
          const firing=!rangeRing.visible;
          tower.aim=null;tower.tier=4;syncClassicCombat();drawBattle();
          const line=scene.getObjectByName('Tower line guide');
          const lineIdle=line.visible;
          tower.aim=site;drawBattle();
          const lineFiring=!line.visible;
          clearSelection();
          const occupied=!buildable(site.cell), count=boardPieces().length;
          damageStructure(site,site.hp);drawBattle();
          return {idle,firing,lineIdle,lineFiring,occupied,free:buildable(site.cell),cell:site.cell,count,...pos};
        });
        assert.deepEqual([blocked.idle,blocked.firing,blocked.lineIdle,blocked.lineFiring,blocked.occupied,blocked.free],
          [true,true,true,true,true,true]);
        await tapPoint(blocked);
        const accepted=await field.evaluate(({cell,x,y})=>({placed:!!board[rowOf(cell)][colOf(cell)],
          target:focusTarget?.kind,element:document.elementFromPoint(x,y)?.tagName}),blocked);
        assert.ok(accepted.placed,`destroyed obstacle accepts direct placement: ${JSON.stringify({...blocked,...accepted,mobile})}`);
        const movement=await field.evaluate(()=>{
          const npc=residents[0];
          chooseTarget(npc);drawBattle();
          const before=npc.vitals.style.transform;
          tickResidents(1,false);drawBattle();
          const follows=before!==npc.vitals.style.transform&&!npc.vitals.querySelector('.unit-name').hidden;
          damageResident(npc,1,npc.x+1,npc.z);clearSelection();drawBattle();
          const damageOnly=!npc.vitals.hidden&&npc.vitals.querySelector('.unit-name').hidden;
          raidWave=4;startRaidWave();spawnRaidBatch({cadence:1});
          raidHud.hidden=false;updateRaidHud();
          const boss=raidImps.find(e=>e.kind==='boss');
          boss.arrivesAt=boss.spawnsAt=battleTime;showArrivals();drawBattle();
          return [follows,damageOnly,boss.bar.hidden];
        });
        assert.deepEqual(movement,[true,true,true]);
        const bounds=await field.locator('#canvas-wrapper').boundingBox(), boss=await field.locator('#boss-hud').boundingBox();
        const raid=await field.locator('#raid-status').boundingBox();
        assert.ok(Math.abs((boss.x+boss.width/2)-(bounds.x+bounds.width/2))<2);
        assert.ok(boss.y-bounds.y<10&&boss.y+boss.height<raid.y);
        assert.ok(palette(await field.locator('#canvas-wrapper').screenshot({path:path.join(output,`field-${mobile?'mobile':'desktop'}.png`)}))>45);
        await field.reload();await endless(field);
        assert.deepEqual(await field.evaluate(({key,cell})=>[lockedCells.has(key),!!board[rowOf(cell)][colOf(cell)],
          structures.find(s=>s.cell===cell).hp],{key:plot.key,cell:blocked.cell}),[false,true,0]);
        await field.context().close();
        const p=await open(viewport,{...legacy,heroHp:1},mobile);
        await endless(p);
        const fatal=await p.evaluate(()=>{
          startRaidWave();spawnRaidBatch({cadence:1});
          const enemy=raidImps[0];enemy.progress=battleMap.path.length-1;
          enemy.spawnsAt=0;pathPosition(enemy);showArrivals();
          mergeInProgress=true;
          tickRaid(.05,combatNow,false);
          const saved=JSON.parse(localStorage.getItem(SAVE_KEY));
          startRaidWave();
          return [hero.hp,defeatedShopkeeper,saved.heroHp,saved.battleEnded,raid===null];
        });
        assert.deepEqual(fatal,[0,true,0,true,true]);
        await p.reload();await endless(p);
        assert.deepEqual(await p.evaluate(()=>[hero.hp,defeatedShopkeeper,raid===null]),[0,true,true]);
        await p.context().close();
      }
      assert.deepEqual(errors,[]);
      console.log(`Classic battlefield: exact unlock, obstacle placement, moving HP/name, range, Boss layout and fatal reload on desktop/touch; zero browser errors (${output})`);
      return;
    }
    if(process.env.CLASSIC_CASTLE_ONLY){
      for(const [viewport,mobile] of [[{width:1366,height:768},false],[{width:844,height:390},true]]){
        const p=await open(viewport,{...legacy,levelMapIds:[]},mobile);
        await useBaseline(p,process.env.CLASSIC_BASELINE);
        const tap=el=>mobile?el.tap():el.click();
        await p.evaluate(()=>{Math.random=()=>.01;});
        await tap(p.locator('#mode-levels'));
        await tap(p.locator('[data-level="16"]'));
        await tap(p.locator('#challenge-actions .btn-primary'));
        await p.locator('#map-veil').waitFor({state:'hidden'});
        const setup=await p.evaluate(()=>{
          for(let i=0;i<25;i++){
            const empty=freePlots();
            if(empty.length){
              const cell=empty.reduce((a,b)=>TD.distance(a,battleMap.path[4],battleMap)<
                TD.distance(b,battleMap.path[4],battleMap)?a:b);
              buyItem(cell);
            }
            const groups=[1,2,3].map(tier=>boardPieces().filter(p=>p.tier===tier));
            const pair=groups.find(g=>g.length>=3)||(!empty.length&&groups.find(g=>g.length>=2));
            if(!pair)continue;
            doMerge(pair[0].r,pair[0].c,pair[1].r,pair[1].c);
            for(let tick=0;mergeInProgress&&tick<20;tick++)stepCombat(50);
            if(mergeInProgress)throw new Error('Castle setup merge did not settle');
          }
          for(let i=0;i<15000&&!run.done;i++){
            stepCombat(50);
            if(raidImps.find(e=>e.kind==='boss'&&activeEnemy(e)))break;
          }
          updateRaidHud();drawBattle();renderer.render(scene,camera);
          const boss=raidImps.find(e=>e.kind==='boss'),bar=document.getElementById('boss-health');
          return {map:battleMap.id,wave:battleWave,hp:hero.hp,bossHp:boss?.maxHp,bar:bar.max,started:!!boss};
        });
        assert.deepEqual({...setup,hp:setup.hp>0},{map:9,wave:5,hp:true,bossHp:334,bar:334,started:true});
        const field=await p.locator(canvasSelector).screenshot({path:path.join(output,`classic-castle-${mobile?'mobile':'desktop'}.png`)});
        assert.ok(palette(field)>60,'Castle battlefield rendered');
        const result=await p.evaluate(()=>{
          const boss=raidImps.find(e=>e.kind==='boss');
          for(let i=0;i<15000&&!run.done;i++)stepCombat(50);
          return {hp:hero.hp,waves:run.cleared,boss:boss?.hp,done:run.done,level:run.level};
        });
        assert.deepEqual({...result,hp:result.hp>0},{hp:true,waves:8,boss:0,done:true,level:16});
        await p.getByText('Level cleared!',{exact:true}).waitFor();
        console.log(`${viewport.width}x${viewport.height}: classic Castle level 16, ${result.waves} waves, Boss 0/${setup.bossHp}, keeper ${result.hp} HP`);
        await p.context().close();
      }
      assert.deepEqual(errors,[]);
      console.log(`Classic Castle: zero browser errors, screenshots ${output}`);
      return;
    }
    if(process.env.CLASSIC_STEP16_ONLY){
      for(const [viewport,mobile] of [[{width:1440,height:900},false],[{width:844,height:390},true]]){
        const p=await open(viewport,legacy,mobile);
        await endless(p);
        const traffic=await p.evaluate(()=>{
          resetRaid(Infinity);startRaidWave();
          raid.batches=[['heavy','imp']];spawnRaidBatch({cadence:1});
          const [a,b]=raidImps;
          a.speed=.95;b.speed=2;
          let margin=Infinity, visible=true, crossing=false, offRoad=true;
          for(let i=0;i<=100;i++){
            tickRaid(.05,combatNow,false);
            drawBattle();
            const cast=[a,b,...residents].filter(unit=>unit.actor.visible);
            if(!a.queued&&!b.queued){visible &&= a.actor.visible&&b.actor.visible;crossing ||= a.progress>b.progress;}
            offRoad &&= residents.every(({actor:{position:{x,z}}})=>!battleMap.path.some(cell=>{
              const road=plotPos(cell);
              return Math.abs(z-road.z)<.5&&Math.abs(x-road.x)<.5;
            }));
            for(let j=0;j<cast.length;j++)for(let k=j+1;k<cast.length;k++){
              const one=cast[j],two=cast[k],p=one.actor.position,q=two.actor.position;
              const r=TD.raidRadius;
              margin=Math.min(margin,Math.hypot(p.x-q.x,p.z-q.z)-r(one)-r(two));
            }
          }
          return {visible,margin,crossing,offRoad};
        });
        assert.ok(traffic.visible&&traffic.margin>=-.000002&&traffic.crossing&&traffic.offRoad,`classic traffic: ${JSON.stringify(traffic)}`);
        console.log(`Classic ${viewport.width}x${viewport.height}: raiders keep their spacing, residents stay off the road`);
        await p.reload();await endless(p);
        await p.evaluate(()=>import('./trial-pixelfx.mjs').then(()=>true));
        for(const tier of [2,8]){
          const gust=await p.evaluate(tier=>{
            resetRaid(Infinity);combatRemainder=0;
            itemGroup.clear();board=newBoard();
            const road=battleMap.path.findIndex((road,i)=>i>1&&freePlots().some(cell=>TD.distance(cell,road,battleMap)===2));
            const cell=freePlots().find(cell=>TD.distance(cell,battleMap.path[road],battleMap)===2);
            placeItemMesh(rowOf(cell),colOf(cell),tier,false);
            startRaidWave();raid.batches=[['heavy']];spawnRaidBatch({cadence:1});
            const [enemy]=raidImps;
            Object.assign(enemy,{spawnsAt:0,arrivesAt:0,progress:road,hp:1000,speed:0});
            pathPosition(enemy);fireTowers();
            const name=tier===2?'gust':'gale', casts=new Map();
            for(let i=0;i<170&&!(casts.size===2&&[...casts.values()].every(s=>s.frame));i++){
              tickRaid(.05,combatNow,false);
              const shot=classicCombat.combat.visuals.find(s=>s.kind==='wind');
              if(!shot||casts.get(shot.id)?.frame)continue;
              tickIdle(0,0);drawBattle();
              const fx=scene.getObjectByName(`Attack FX: ${name}`), sprite=fx.children[0];
              const point=fx.getWorldPosition(new THREE.Vector3());
              if(!casts.has(shot.id)){
                const mouth=ShopVisuals.windMouth(shot.source.mesh.userData.visual,tier,new THREE.Vector3());
                casts.set(shot.id,{start:shot.start,time:shot.until-shot.start,point,
                  hit:[enemy.hp,enemy.wind.amount],onlySprite:fx.children.length===1 && !!sprite.material.map,
                  aligned:mouth.distanceTo(point)<1e-6,first:sprite.material.map});
              }
              const proof=casts.get(shot.id), age=classicCombat.time-shot.start;
              if(age<500)continue;
              const delta=point.sub(proof.point);
              proof.forward=shot.axis.c*delta.x+shot.axis.r*delta.z;
              proof.cross=Math.abs(shot.axis.c*delta.z-shot.axis.r*delta.x);
              proof.animated=sprite.material.map!==proof.first;
              proof.upright=sprite.quaternion.angleTo(camera.quaternion)<1e-5;
              const snapshot=()=>renderer.domElement.toDataURL('image/png').split(',')[1];
              renderer.render(scene,camera);proof.frame=snapshot();
              sprite.visible=false;
              renderer.render(scene,camera);proof.without=snapshot();
              sprite.visible=true;
              delete proof.first;
            }
            return [...casts.values()];
          },tier);
          assert.equal(gust.length,2);
          assert.equal(gust[1].start-gust[0].start,tier===2?4000:5500,'cooldown independent of sprite lifetime');
          for(const [index,cast] of gust.entries()){
            const {frame,without,...proof}=cast;
            assert.ok(cast.onlySprite&&cast.aligned&&cast.animated&&cast.upright&&cast.forward>.6&&cast.cross<1e-6,
              `T${tier} #${index+1}: ${JSON.stringify(proof)}`);
            assert.equal(cast.time,tier===2?1300:1450);
            assert.deepEqual(cast.hit,[1000-(index+1)*(tier===2?4:72),tier===2?.5:.55]);
            const windImage=Buffer.from(frame,'base64');
            const before=PNG.sync.read(Buffer.from(without,'base64')),after=PNG.sync.read(windImage);
            assert.ok(changedPixels(before,after,after.width>>1,after.height>>1,Math.max(after.width,after.height))>90,
              `T${tier} must visibly change the battlefield on each cast`);
            fs.writeFileSync(path.join(output,`classic-wind-T${tier}-${mobile?'mobile':'desktop'}-${index+1}.png`),windImage);
          }
        }
        const pulses=await p.evaluate(()=>{
          resetRaid(Infinity);
          itemGroup.clear();board=newBoard();
          const road=battleMap.path.findIndex((road,i)=>i>0&&freePlots().some(cell=>TD.distance(cell,road,battleMap)===1));
          const cell=freePlots().find(cell=>TD.distance(cell,battleMap.path[road],battleMap)===1);
          placeItemMesh(rowOf(cell),colOf(cell),6,false);
          startRaidWave();raid.batches=[['heavy']];spawnRaidBatch({cadence:1});
          const [enemy]=raidImps;
          Object.assign(enemy,{spawnsAt:0,arrivesAt:0,progress:road,hp:1000,speed:0});
          pathPosition(enemy);
          const times=[0,250,300,900,1500,3250,3300],samples=[];
          fireTowers();
          for(let t=0;t<=times.at(-1);t+=50){
            if(tickIfDue(t))samples.push(enemy.hp);
          }
          function tickIfDue(t){if(t)tickRaid(.05,t,false);return times.includes(t);}
          return samples;
        });
        assert.deepEqual(pulses,[1000,1000,988,976,964,964,952],'Classic T6 pulse timing and repeat');
        const possession=await p.evaluate(()=>{
          resetRaid(Infinity);
          itemGroup.clear();board=newBoard();
          const road=battleMap.path.findIndex((road,i)=>i>1&&i<battleMap.path.length-2&&
            freePlots().some(cell=>TD.distance(cell,road,battleMap)===1));
          const cell=freePlots().find(cell=>TD.distance(cell,battleMap.path[road],battleMap)===1);
          placeItemMesh(rowOf(cell),colOf(cell),3,false);
          startRaidWave();raid.batches=[['heavy','cat','raven']];spawnRaidBatch({cadence:1});
          const [host,follower,flier]=raidImps;
          for(const [enemy,offset] of [[host,0],[follower,.5],[flier,.4]]){
            Object.assign(enemy,{spawnsAt:0,arrivesAt:0,progress:road-offset,hp:1000,speed:0});
            pathPosition(enemy);
          }
          raidNextAt=Infinity;
          focusTarget=host;fireTowers();
          const advance=n=>{for(let i=0;i<n;i++)tickRaid(.05,combatNow,false);};
          advance(5);drawBattle();
          const {combat}=classicCombat;
          const active=[combat.possession?.start,!host.possessionBadge.hidden,focusTarget===null,
            !host.button.hidden,combat.hit(host,60),host.hp];
          board[rowOf(cell)][colOf(cell)].ready=Infinity;
          advance(99);
          const before=[combat.stats.bites,combat.stats.counters,host.hp,follower.hp,flier.hp];
          advance(1);drawBattle();
          return {active,before,after:[!!combat.possession,combat.gapUntil,host.possessionBadge.hidden,host.hp]};
        });
        assert.deepEqual(possession,{active:[250,true,true,false,false,1000],
          before:[12,9,955,928,1000],after:[false,7750,true,955]});
        const retreat=await p.evaluate(()=>{
          resetRaid(Infinity);
          itemGroup.clear();board=newBoard();
          const road=battleMap.path.findIndex((road,i)=>i>1&&i<battleMap.path.length-2&&
            freePlots().some(cell=>TD.distance(cell,road,battleMap)===1));
          const cell=freePlots().find(cell=>TD.distance(cell,battleMap.path[road],battleMap)===1);
          placeItemMesh(rowOf(cell),colOf(cell),3,false);
          startRaidWave();raid.batches=[['heavy','imp']];spawnRaidBatch({cadence:1});
          const [host,rear]=raidImps;
          for(const [actor,offset,speed] of [[host,0,1],[rear,.7,.05]]){
            Object.assign(actor,{spawnsAt:0,arrivesAt:0,progress:road-offset,hp:1000,speed});
            pathPosition(actor);
          }
          fireTowers();
          function advance(n){
            for(let i=0;i<n;i++){tickRaid(.05,combatNow,false);drawBattle();}
          }
          advance(5);
          const {combat}=classicCombat, from=host.progress, stride=host.stride, before=host.el.style.cssText;
          advance(9);
          const next=TD.routePoint(battleMap,host.progress-.04),heading=host.rig.model.rotation.y;
          const facing=Math.cos(heading),side=Math.sin(heading);
          return {reverse:host.progress<from,walking:host.stride>stride&&Math.abs(host.rig.legs[0].rotation.x)>.01,
            rearFacing:(next.r-host.r)*facing+(next.c-host.c)*side>.039,
            strike:host.rig.body.position.z>.04&&host.possessionBadge.hasAttribute('data-strike'),
            marker:!host.possessionBadge.hidden&&host.el.style.cssText!==before&&host.el.getBoundingClientRect().width>0,
            rear:[rear.hp,rear.slow.some(s=>s.amount===.2)],bites:combat.stats.bites};
        });
        assert.deepEqual(retreat,{reverse:true,walking:true,rearFacing:true,strike:true,marker:true,rear:[994,true],bites:1});
        await p.screenshot({path:path.join(output,`classic-bat-retreat-${mobile?'mobile':'desktop'}.png`)});
        const skull=await p.evaluate(()=>{
          resetRaid(Infinity);
          itemGroup.clear();board=newBoard();
          const road=battleMap.path.findIndex((road,i)=>i>1&&freePlots().some(cell=>TD.distance(cell,road,battleMap)===1));
          const cell=freePlots().find(cell=>TD.distance(cell,battleMap.path[road],battleMap)===1);
          placeItemMesh(rowOf(cell),colOf(cell),7,false);
          startRaidWave();raid.batches=[['heavy','imp']];spawnRaidBatch({cadence:1});
          const [main,splash]=raidImps;
          for(const [enemy,offset] of [[main,0],[splash,.3]]){
            Object.assign(enemy,{spawnsAt:0,arrivesAt:0,progress:road-offset,hp:1000,speed:0});
            pathPosition(enemy);
          }
          fireTowers();
          const {combat}=classicCombat,shot=combat.effects[0],ready=board[rowOf(cell)][colOf(cell)].ready;
          removeFromScene(board[rowOf(cell)][colOf(cell)].mesh);board[rowOf(cell)][colOf(cell)]=null;
          for(let elapsed=50;elapsed<=shot.at;elapsed+=50)tickRaid(.05,combatNow,false);
          drawBattle();
          return [shot.kind,shot.at,shot.radius,ready,main.hp,splash.hp,combat.visuals.some(s=>s.kind==='blast')];
        });
        assert.deepEqual(skull,['head',200,1.15,2500,973,985,true]);
        await p.screenshot({path:path.join(output,`classic-step16-${mobile?'mobile':'desktop'}.png`)});
        const blitz=await p.evaluate(()=>{
          startChallenge(0);finishMapTransition();
          resetRaid(Infinity);
          itemGroup.clear();board=newBoard();
          const road=battleMap.path.findIndex((road,i)=>i>0&&freePlots().some(cell=>TD.distance(cell,road,battleMap)===1));
          const cell=freePlots().find(cell=>TD.distance(cell,battleMap.path[road],battleMap)===1);
          placeItemMesh(rowOf(cell),colOf(cell),1,false);
          startRaidWave();raid.batches=[['heavy','imp']];spawnRaidBatch({cadence:1});
          const [enemy,spare]=raidImps;
          for(const [target,hp] of [[enemy,4.5],[spare,100]]){
            Object.assign(target,{spawnsAt:0,arrivesAt:0,progress:road,hp,speed:0});pathPosition(target);
          }
          const tower=board[rowOf(cell)][colOf(cell)],deadline=run.deadline;
          combatNow=deadline-150;battleTime=combatNow/1000;combatRemainder=0;
          fireTowers();stepCombat(100);tower.ready=0;stepCombat(50);
          return [enemy.hp,spare.hp,run.done,combatNow===deadline,run.score>0,tower.ready];
        });
        assert.deepEqual(blitz,[0,100,true,true,true,0]);
        await p.context().close();
      }
      assert.deepEqual(errors,[]);
      console.log(`Classic STEP16 desktop/mobile: ${output}`);
      return;
    }
    async function classicActorProof(p){
      return p.evaluate(()=>{
        resetRaid(Infinity);
        const kinds=Object.keys(ClassicArt.enemySpans),sizes={},gaits={},npcClearance=[];
        const pos=plotPos(battleMap.path[6]);
        const axes=[0,.55,1.34,Math.PI/2],q=new THREE.Vector3();
        function span(root){
          const box=new THREE.Box3();
          root.traverseVisible(mesh=>{
            if(!mesh.isMesh)return;
            if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
            const {min,max}=mesh.geometry.boundingBox;
            for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])
              box.expandByPoint(q.set(x,y,z).applyMatrix4(mesh.matrixWorld));
          });
          const dim=box.getSize(q);return [dim.x,dim.y,dim.z];
        }
        const towers=Array.from({length:8},(_,i)=>createItemMesh(i+1).userData);
        const towerSpans=towers.map(({heading})=>Math.max(...axes.flatMap(yaw=>{
          heading.rotation.y=yaw;heading.updateWorldMatrix(true,true);return span(heading);
        })));
        startRaidWave();raid.batches=[kinds];spawnRaidBatch({cadence:1});battleTime=12;
        for(const imp of raidImps){
          imp.x=pos.x;imp.z=pos.z;imp.el.hidden=false;imp.spawnsAt=0;
          drawActor(imp,imp.x,imp.z);
          const first=imp.rig.body.position.y;
          drawActor(imp,imp.x+.2,imp.z);
          const east=imp.rig.model.rotation.y;
          drawActor(imp,imp.x+.2,imp.z-.15);
          const north=imp.rig.model.rotation.y;
          const rig=imp.rig,frames=new Set(),bounds=[];
          for(let i=0;i<32;i++){
            ClassicArt.poseActor(rig,i*.043,i/22,true,true);
            const part=rig.frames?rig.frames.findIndex(m=>m.visible):
              rig.parts?.legs?.[0]??rig.parts?.arms?.[0].arm??rig.legs?.[0]??rig.torso??rig.body;
            frames.add(typeof part==='number'?part:JSON.stringify([part.rotation.toArray(),part.position.toArray(),rig.body.position.y]));
            bounds.push(...axes.flatMap(yaw=>{
              rig.model.rotation.y=yaw;rig.model.updateWorldMatrix(true,true);return span(rig.body);
            }));
          }
          gaits[imp.kind]={east,north,first,frames:frames.size};
          sizes[imp.kind]=Math.max(...bounds);
        }
        for(let i=0;i<300;i++){
          tickResidents(.08,false);
          for(const npc of residents){
            drawActor(npc,npc.x,npc.z);
            npcClearance.push(Math.min(...battleMap.path.map(cell=>{
              const p=plotPos(cell);return Math.hypot(npc.x-p.x,npc.z-p.z);
            })));
          }
        }
        const halos=scenery.getObjectByName('Lamp halos'),pool=scenery.getObjectByName('Lamp ground pools');
        const lights=[];
        scene.traverse(obj=>{if(obj.isPointLight)lights.push(obj.id);});
        const placement=new THREE.Matrix4(),headings=new Set();
        for(let i=0;i<pool.count;i++){pool.getMatrixAt(i,placement);headings.add(placement.elements[2].toFixed(2));}
        const textures=towers.map(({visual})=>visual.children[0].material.map.image.width);
        resetRaid(Infinity);
        freePlots().slice(0,8).forEach((cell,i)=>placeItemMesh(rowOf(cell),colOf(cell),i+1,false));
        return {sizes,gaits,towerSpans,textures,npcClearance:Math.min(...npcClearance),
          lamps:{copies:pool.count,halos:halos.count,headings:headings.size,lights:lights.length}};
      });
    }
    async function pressScene(p,kind,mobile){
      const point=await p.evaluate(kind=>{
        const site=sceneTargets().find(s=>s.kind===kind&&targetAvailable(s));
        const pos=screenPoint(site.hit.getWorldPosition(new THREE.Vector3()));
        const front=document.elementFromPoint(pos.x,pos.y);
        if(front!==renderer.domElement)throw Error(`Obstructed ${kind} at ${JSON.stringify(pos)}: ${front?.outerHTML.slice(0,160)}`);
        return pos;
      },kind);
      if(mobile)await p.touchscreen.tap(point.x,point.y);
      else await p.mouse.click(point.x,point.y);
      await p.waitForFunction(kind=>focusTarget?.kind===kind,kind,{timeout:5000}).catch(async error=>{
        const focus=await p.evaluate(()=>focusTarget?.kind||selected||null);
        throw Error(`${kind} did not select at ${JSON.stringify(point)}; focus=${JSON.stringify(focus)}`,{cause:error});
      });
    }
    if(process.env.CLASSIC_ART_ONLY){
      for(const [width,height,mobile] of [[1366,768,false],[390,844,true],[844,390,true]]){
        const p=await open({width,height},{...legacy,board:[]},mobile);
        await endless(p);
        await p.waitForFunction(()=>!mapTransition);
        const proof=await classicActorProof(p);
        assert.equal(Object.keys(proof.sizes).length,12);
        for(const [kind,span] of Object.entries(proof.sizes)){
          assert.ok(span<=(kind==='boss'?1.18:1)&&span>=Math.max(...proof.towerSpans),
            `${kind}: ${span}; towers ${proof.towerSpans}`);
          const {east,north,frames}=proof.gaits[kind];
          assert.ok(Math.abs(east-Math.PI/2)<.001&&Math.abs(Math.abs(north)-Math.PI)<.001&&frames>=2,JSON.stringify(proof.gaits));
        }
        assert.ok(proof.gaits.cat.first===0&&proof.gaits.skeleton.first<0&&proof.gaits.zombie.first<0);
        assert.ok(proof.lamps.copies>3&&proof.lamps.halos===2*proof.lamps.copies&&proof.lamps.headings>1&&proof.lamps.lights===1);
        assert.ok(proof.npcClearance>=.9);
        assert.deepEqual(proof.textures,Array(8).fill(64));
        await p.screenshot({path:path.join(output,`classic-${width}x${height}-pieces.png`)});
        await walkFromHouse(p);
        await p.evaluate(()=>{
          resetRaid(Infinity);startRaidWave();raid.batches=[['imp','flying','boss']];spawnRaidBatch({cadence:1});
          battleTime=5;showArrivals();
          raidImps.forEach((imp,i)=>{imp.progress=6+i*2;pathPosition(imp);});
          drawBattle();raidBurst(centerOf(raidImps.at(-1).el),true);
        });
        await p.locator('.classic-fx[data-fx="plasma"]').waitFor();
        const battle=await p.screenshot({path:path.join(output,`classic-${width}x${height}-raid.png`)});
        assert.ok(palette(battle)>45,'Raid screenshot renders');
        await p.context().close();
        console.log(`${width}x${height}: 8 materials, 12 moving models, 600 NPC positions, lamp batches, house entry and pixelfx`,
          Object.fromEntries(Object.entries(proof.sizes).map(([k,v])=>[k,+v.toFixed(2)])));
      }
      for(const [viewport,mobile] of [[{width:1440,height:900},false],[{width:390,height:844},true]]){
        await residentTargets(viewport,mobile);
        await buildingTargets(viewport,mobile);
      }
      const entry=await browser.newPage();
      entry.on('pageerror',e=>errors.push(e.message));
      await entry.goto(`http://127.0.0.1:${server.address().port}/index.html`);
      await entry.waitForURL('**/classic.html');
      await entry.locator('#mode-levels').waitFor();
      assert.equal(await entry.locator('.mode-card').count(),3);
      await entry.context().close();
      assert.deepEqual(errors,[]);
      console.log(`Classic art: zero browser errors (${output})`);
      return;
    }
    async function residentTargets(viewport,mobile){
      const p=await open(viewport,{...legacy,board:[],coins:211},mobile);
      await endless(p);
      const spot=await p.evaluate(()=>{
        resetRaid(Infinity);
        const npc=residents[0];
        const available=()=>freePlots().find(cell=>{
          const {x,z}=plotPos(cell);return Math.hypot(npc.x-x,npc.z-z)<TrialCombat.rules[6].reach-.3;
        });
        const visible=()=>{
          const pos=screenPoint(npc.hit.getWorldPosition(new THREE.Vector3()));
          const event={clientX:pos.x,clientY:pos.y,pointerType:'mouse'};
          pointRay(event);
          return document.elementFromPoint(pos.x,pos.y)===renderer.domElement&&targetUnderPointer(event,null)===npc;
        };
        const connected=new Set([npc.at]);
        for(const node of connected)for(const next of node.neighbors)connected.add(next);
        for(const at of connected){
          TD.spawnResident(npc,at);worldPosition(npc);
          drawBattle();
          if(available()!==undefined&&visible())break;
        }
        const plot=available();
        if(plot===undefined||!npc.at||!visible())throw Error('No visible resident test position');
        const r=rowOf(plot),c=colOf(plot);placeItemMesh(r,c,6,false);
        fireTowers();
        if(npc.hp!==npc.maxHp||board[r][c].ready!==0)throw Error('Automatic tower targeted a resident');
        return {r,c};
      });
      const cat=p.getByRole('button',{name:/Mutant cat/});
      await cat.waitFor();
      assert.equal(await p.locator('.resident-vitals:visible').count(),0);
      await pressScene(p,'cat',mobile);
      assert.match(await p.locator('.resident-vitals.unit-selected .unit-hp-value').textContent(),/^\d+ \/ \d+$/);
      await p.screenshot({path:path.join(output,`residents-${mobile?'mobile':'desktop'}.png`)});
      await p.waitForFunction(()=>residents[0].hp===residents[0].maxHp-TD.towers[6].damage);
      const data=await p.evaluate(({r,c})=>{
        const npc=residents[0],tower=board[r][c],sameArt=npc.rig.skin==='cat'&&npc.rig.parts.legs.length===4;
        const running=npc.fleeUntil>battleTime&&focusTarget===npc;
        clearSelection();drawBattle();
        const linger=!npc.vitals.hidden&&npc.vitals.querySelector('.unit-hp-value').hidden;
        chooseTarget(npc);
        let distance=0;
        for(let i=0;i<9;i++){
          const x=npc.x,z=npc.z;tickResidents(.02,false);distance+=Math.hypot(npc.x-x,npc.z-z);
        }
        const wallet=coins,runCash=workshop.balance,wave=battleWave;
        tower.ready=0;fireTowers();
        const defeated=npc.hp===0&&!npc.actor.visible&&!focusTarget;
        const intact=coins===wallet&&workshop.balance===runCash&&battleWave===wave&&!raid;
        battleTime=npc.respawnAt-.1;tickResidents(0,false);
        const waiting=!npc.hp;
        battleTime+=.11;tickResidents(0,false);
        const timed=npc.hp===npc.maxHp;
        damageResident(npc,npc.hp,tower.mesh.position.x,tower.mesh.position.z);
        startRaidWave();
        const next=npc.hp===0&&raid.defeated===0&&raid.earned===0;
        return {running,defeated,intact,waiting,timed,next,sameArt,distance,linger};
      },spot);
      const {distance,...proof}=data;
      assert.deepEqual(proof,{running:true,defeated:true,intact:true,waiting:true,timed:true,next:true,sameArt:true,linger:true});
      assert.ok(distance>.125,'Fleeing resident did not move faster');
      if(!mobile){
        const cast=await p.evaluate(()=>{
          const npc=residents[0],wanted=['cat','raven','skeleton','zombie','scarecrow','specter','vampire'];
          const seen=new Set();
          for(let wave=2;wave<=8;wave++){
            resetRaid(Infinity);raidWave=wave-1;startRaidWave();
            for(let i=0;i<raid.batches.length;i++)spawnRaidBatch({cadence:1});
            for(const imp of raidImps){
              if(wanted.includes(imp.kind)&&imp.rig.body.parent===imp.rig.model)
                seen.add(imp.kind);
            }
          }
          damageResident(npc,npc.hp,npc.x,npc.z);
          return [...seen].sort();
        });
        assert.deepEqual(cast,['cat','raven','scarecrow','skeleton','specter','vampire','zombie']);
        await p.reload();
        await p.waitForFunction(()=>!document.querySelector('#mode-endless').disabled);
        await endless(p);
        assert.deepEqual(await p.evaluate(()=>[residents[0].hp,residents[0].actor.visible,workshop.balance]),[0,false,12]);
        await p.evaluate(()=>startEndless(true));
        assert.ok(await p.evaluate(()=>residents.every(n=>n.hp===n.maxHp)&&workshop.balance===12));
      }
      await p.context().close();
      console.log(`Resident ${mobile?'touch':'desktop'}: manual hit, flee, no currency, timed respawn without an early wave reset`);
    }
    async function buildingTargets(viewport,mobile){
      const p=await open(viewport,{...legacy,board:[],coins:211,raidWave:4},mobile);
      await endless(p);
      const position=await p.evaluate(()=>{
        resetRaid(Infinity);
        const cell=freePlots().find(cell=>structures.slice(0,3).every(s=>{
          const v=plotPos(cell);return TD.inRange(v.x,v.z,s,TrialCombat.rules[8].reach+(battleMap.high.includes(cell)?.5:0));
        }));
        const r=rowOf(cell),c=colOf(cell);placeItemMesh(r,c,8,false);
        const tower=board[r][c];
        // Track a moving enemy while the tower is still on cooldown.
        startRaidWave();
        mergeInProgress=true;spawnRaidBatch({cadence:1});mergeInProgress=false;raid.pendingShift=[];
        const boss=raidImps.find(e=>e.kind==='boss');
        boss.spawnsAt=battleTime;boss.r=r;boss.c=c+1;boss.progress=5;
        tower.ready=Infinity;fireTowers();tickIdle(.1);
        assertQA(Math.abs(tower.mesh.userData.heading.rotation.y-Math.PI/2)<.0001);
        boss.r=r-1;boss.c=c;fireTowers();tickIdle(.1);
        assertQA(Math.abs(Math.abs(tower.mesh.userData.heading.rotation.y)-Math.PI)<.0001);
        boss.c=c+6;fireTowers();tickIdle(.1);
        assertQA(Math.abs(tower.mesh.userData.heading.rotation.y)<.0001);
        assertQA(structures.every(s=>s.hp===s.maxHp)&&raid.defeated===0);
        resetRaid(Infinity);return {r,c};
        function assertQA(result){if(!result)throw Error('Unexpected automatic tower orientation or building damage');}
      });
      const point=await boardPoint(p,position.r,position.c,true);
      const selectTower=async()=>mobile?p.touchscreen.tap(point.x,point.y):p.mouse.click(point.x,point.y);
      await selectTower();
      const pumpkins=p.getByRole('button',{name:/Pumpkin pile.*42.*New build plot/});
      const cabin=p.getByRole('button',{name:/Abandoned cabin.*110.*New build plot/});
      await cabin.waitFor();
      await p.waitForFunction(({r,c})=>selected?.r===r&&selected?.c===c&&!selectionInfo.hidden,position,{timeout:5000});
      assert.match(await p.locator('#selection-detail').innerText(),/^Range: .+ tiles · 5.5s cooldown$/);
      assert.ok(await p.locator('#td-recycle').isEnabled());
      assert.ok(await p.evaluate(()=>!!rangeRing&&!!selRing));
      if(mobile)await p.locator('#td-recycle').tap();else await p.locator('#td-recycle').click();
      assert.ok(await p.evaluate(({r,c})=>!board[r][c]&&!selected&&!selRing,position));
      await p.evaluate(({r,c})=>{
        placeItemMesh(r,c,8,false);board[r][c].ready=Infinity;
      },position);
      await selectTower();
      await p.waitForFunction(()=>!!selected);
      const empty=await p.evaluate(()=>{
        const pad=freePlots().find(cell=>rowOf(cell)===0);
        return screenPoint(plotPos(pad));
      });
      const count=await p.evaluate(()=>boardPieces().length);
      if(mobile)await p.touchscreen.tap(empty.x,empty.y);else await p.mouse.click(empty.x,empty.y);
      await p.waitForFunction(()=>!selected&&!focusTarget);
      assert.equal(await p.evaluate(()=>boardPieces().length),count);
      const area=p.locator('#canvas-wrapper');
      const before=await area.screenshot({path:path.join(output,`targets-${mobile?'mobile':'desktop'}.png`)});
      assert.ok(palette(before)>110,'battlefield failed to render with target controls');
      if(mobile)await pressScene(p,'pumpkins',true);
      else {await pumpkins.focus();await p.keyboard.press('Enter');}
      assert.equal(await pumpkins.getAttribute('aria-pressed'),'true');
      assert.equal(await p.locator('.resident-vitals.unit-selected .unit-name').innerText(),'Pumpkin pile');
      assert.ok(await p.evaluate(()=>focusRing.visible&&!selected&&!rangeRing));
      const clear=p.getByRole('button',{name:'Clear selection'});
      if(mobile)await clear.tap();else await p.keyboard.press('Escape');
      assert.equal(await pumpkins.getAttribute('aria-pressed'),'false');
      await p.evaluate(()=>{
        // Isolate point targeting; the separate Boss suite exercises plot relocation.
        raidWave=4;startRaidWave();mergeInProgress=true;spawnRaidBatch({cadence:1});
        mergeInProgress=false;raid.pendingShift=[];raid.nextBatch=Infinity;
        raidImps.forEach(e=>{e.arrivesAt=e.spawnsAt=Infinity;});
        raidHud.hidden=false;updateRaidHud();
      });
      assert.ok(await p.locator('#boss-hud').isVisible());
      if(mobile)await p.screenshot({path:path.join(output,'targets-mobile-boss.png')});
      await pressScene(p,'pumpkins',mobile);
      const damage=await p.evaluate(({r,c})=>{
        // Real Boss movement and firing loop; force the wave number but not the damage.
        const boss=raidImps.find(e=>e.kind==='boss'),tower=board[r][c],site=focusTarget;
        const index=battleMap.path.findIndex(cell=>{
          const {x,z}=tower.mesh.position;return TD.inRange(x,z,plotPos(cell),classicAttackRange(plotIndex(r,c)));
        });
        boss.arrivesAt=boss.spawnsAt=battleTime;boss.progress=index;pathPosition(boss);
        raid.nextBatch=Infinity;showArrivals();
        const hp=boss.hp,progress=boss.progress,wave=battleWave,coinsBefore=coins;
        tower.ready=0;tickRaid(.05);
        const first=site.hp;const kept=focusTarget===site;
        tower.ready=0;tickRaid(.05);
        const noCredit=raid.defeated===0&&raid.earned===0&&battleWave===wave&&coins===coinsBefore;
        return {first,kept,zero:site.hp===0,auto:!focusTarget,balance:workshop.balance,noCredit,
          boss:boss.hp===hp&&boss.progress>progress&&!bossHud.hidden};
      },position);
      assert.deepEqual(damage,{first:6,kept:true,zero:true,auto:true,balance:12,noCredit:true,boss:true});
      await p.evaluate(()=>{raidImps.find(e=>e.kind==='boss').speed=0;drawBattle();});
      assert.ok(await p.locator('#boss-health').isVisible());
      await pressScene(p,'boss',mobile);
      assert.equal(await p.locator('.imp-boss.unit-selected .unit-name').textContent(),'The Hollow King');
      assert.match(await p.locator('#boss-health-text').innerText(),/800 \/ 800/);
      assert.equal(await p.locator('.imp-boss .imp-hp').isVisible(),false);
      const bossHealth=await p.evaluate(({r,c})=>{
        board[r][c].ready=0;fireTowers();
        const initial=focusTarget.hp;
        for(let i=0;i<7;i++)tickRaid(.05,combatNow,false);
        return [initial,focusTarget.hp,focusTarget.bar.value];
      },position);
      assert.deepEqual(bossHealth,[800,800-72,800-72]);
      await pressScene(p,'graves',mobile);
      assert.ok(await p.locator('#boss-health').isVisible());
      await p.evaluate(({r,c})=>{for(let i=0;i<2;i++){board[r][c].ready=0;fireTowers();}},position);
      assert.deepEqual(await p.evaluate(()=>[toolStock('shuffle'),shopState.inventory.shuffle]),[1,0]);
      if(!mobile){
        await pressScene(p,'cabin',false);
        await p.evaluate(({r,c})=>{board[r][c].ready=0;fireTowers();board[r][c].ready=Infinity;saveGame();},position);
        await p.reload();
        await p.waitForFunction(()=>!document.querySelector('#mode-endless').disabled);
        await endless(p);
        assert.deepEqual(await p.evaluate(()=>[structures[0].hp,structures[1].hp,
          structures[2].hp,focusTarget,workshop.balance,toolStock('shuffle')]),[0,0,74,null,12,1]);
        await pressScene(p,'cabin',false);
        const plot=await p.evaluate(({r,c})=>{
          const tower=board[r][c],site=focusTarget;
          for(let i=0;i<3;i++){tower.ready=0;fireTowers();}
          return {r:rowOf(site.cell),c:colOf(site.cell),open:buildable(site.cell)&&freePlots().includes(site.cell)};
        },position);
        assert.equal(plot.open,true);
        const empty=await boardPoint(p,plot.r,plot.c,false);
        const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.outerHTML.slice(0,140),empty);
        assert.match(hit,/^<canvas/,JSON.stringify({plot,empty,hit}));
        await p.mouse.click(empty.x,empty.y);
        assert.ok(await p.evaluate(({r,c})=>!!board[r][c],plot),JSON.stringify({plot,empty,hit}));
        await p.locator('#btn-buy-item').click();
        assert.deepEqual(await p.evaluate(()=>[workshop.balance,coins]),[0,211]);
        const hammer=p.locator('[data-tool="hammer"]');await hammer.click();
        const newTower=await boardPoint(p,plot.r,plot.c,true);await p.mouse.click(newTower.x,newTower.y);
        assert.deepEqual(await p.evaluate(()=>[toolStock('hammer'),workshop.balance,coins,toolStock('shuffle')]),[Infinity,0,211,1]);
        await p.locator('#btn-modes').click();
        if(await p.evaluate(()=>SHOP_OPEN)){
          await p.locator('#open-shop').click();
          await p.locator('#shop-tab-items').click();
          assert.equal(await p.locator('[data-product="hammer"]').count(),0);
          await p.keyboard.press('Escape');
        }
        await p.evaluate(()=>startEndless(true));
        assert.ok(await p.evaluate(()=>structures.every(s=>s.hp===s.maxHp)&&workshop.balance===12&&toolStock('hammer')===Infinity));
      }else{
        await p.locator('#language-switch').click();
        assert.equal(await p.getByRole('button',{name:/废弃小屋.*新增建造格/}).count(),1);
        assert.ok(await p.evaluate(()=>text('structureBroken','pumpkins','coins',20)==='南瓜堆已摧毁 · 新增建造格'));
        await p.screenshot({path:path.join(output,'targets-mobile-zh-boss.png')});
      }
      await p.context().close();
      console.log(`Targeting ${mobile?'touch':'desktop'}: piece range, blank cancel, prop focus, Boss isolation and run loot`);
    }
    async function sharedArtwork(viewport,mobile){
      const p=await open(viewport,{...legacy,coins:1500,owned:['neon','retro','pumpkin','pointed','bat','hat','crown','jack']},mobile);
      const device=mobile?'mobile':'desktop';
      const shot=(name)=>p.screenshot({path:path.join(output,`art-${device}-${name}.png`)});
      const thumbs=await p.evaluate(()=>Object.values(pieceIcons));
      assert.equal(new Set(thumbs.flat()).size,25);
      for(const src of new Set(thumbs.flat())){
        const png=PNG.sync.read(Buffer.from(src.split(',')[1],'base64'));
        let covered=0;
        for(let i=3;i<png.data.length;i+=4){
          assert.ok(png.data[i]===0||png.data[i]===255);
          if(png.data[i])covered++;
        }
        assert.equal(png.width,48);assert.equal(png.height,48);
        assert.ok(covered>200&&covered<1800,`thumbnail silhouette: ${covered}`);
      }
      await endless(p);
      const common=await p.evaluate(()=>{
        const all=[];
        for(let tier=1;tier<=8;tier++){
          ghosts[0].tier=tier;renderGhosts(0);
          trayQueue=[tier,tier];updateTrayUI();
          shelf[0]={tier};renderShopUI();
          all.push(['#ghost-0 .ghost-want img','#tray-current img','#tray-next img','.shelf-slot.occupied img'].every(
            selector=>document.querySelector(selector)?.src===pieceIcon(tier)));
        }
        ghosts[0].tier=1;ghosts[1].tier=2;renderGhosts();trayQueue=[1,2];updateTrayUI();
        shelf[0]={tier:2};renderShopUI();
        return all;
      });
      assert.deepEqual(common,Array(8).fill(true));
      await shot('orders');
      const sold=await p.evaluate(()=>{
        const pair=boardPieces().find(x=>x.tier===1);
        selected={r:pair.r,c:pair.c};document.getElementById('ghost-0').click();
        return [document.querySelector('.item-flight')?.src===pieceIcon(1),
          document.querySelector('.coin-fly')?.src===document.querySelector('#coins-display img').src,
          ghosts[0].state];
      });
      assert.deepEqual(sold,[true,true,'waiting']);
      await p.locator('#btn-modes').click();
      if(await p.evaluate(()=>SHOP_OPEN))await p.locator('#open-shop').click();
      else await p.evaluate(()=>{SHOP_OPEN=true;openMetaShop();SHOP_OPEN=false;}); // shop art is still shipped, only its entry is hidden
      for(const cursor of ['pumpkin','bat','pointed','ghost']){
        await p.locator(`[data-offer="${cursor}"]`).click();
        assert.ok(await p.evaluate(id=>{
          const img=document.querySelector(`[data-product="${id}"] .shop-preview img`);
          return img.src===cursorIcons[id]&&img.naturalWidth===32&&
            document.documentElement.style.getPropertyValue('--equipped-cursor').includes(img.src)&&
            (!matchMedia('(pointer:fine)').matches||getComputedStyle(renderer.domElement).cursor.includes(img.src));
        },cursor));
      }
      await p.locator('#shop-tab-board').click();
      assert.equal(await p.locator('.shop-preview img').count(),4);
      await p.locator('#shop-tab-ghosts').click();
      await p.locator('[data-offer="crown"]').click();
      assert.ok(await p.evaluate(()=>document.querySelector('[data-product=crown] .ghost-outfit img').src===
        document.querySelector('.ghost-icon .ghost-outfit img').src));
      await shot('outfits');
      await p.locator('#shop-tab-pieces').click();
      for(const skin of ['neon','retro','classic']){
        await p.locator(`[data-offer="${skin}"]`).click();
        assert.ok(await p.evaluate(id=>{
          const preview=document.querySelector(`[data-product="${id}"] .shop-preview img`);
          const model=boardPieces().find(piece=>piece.tier===2);
          const mesh=board[model.r][model.c].mesh.userData.visual.children[0];
          return preview.src===pieceIcon(2)&&document.querySelector('#ghost-1 .ghost-want img').src===preview.src&&
            document.querySelector('#tray-next img').src===preview.src&&
            document.querySelector('.shelf-slot.occupied img').src===preview.src&&
            mesh.material===pieceMaterial(mesh.userData.baseMaterial,id);
        },skin));
      }
      await shot('skins');
      await p.locator('#shop-tab-items').click();
      assert.ok(await p.evaluate(()=>HauntedShop.catalog.items.filter(item=>item.id!=='hammer').every(item=>
        document.querySelector(`[data-product="${item.id}"] img`).src===
        document.querySelector(`[data-tool="${item.id}"]>.sprite`).src)));
      await shot('tools');
      await p.locator('#close-shop').click();
      await p.locator('#language-switch').click();
      assert.ok(await p.evaluate(()=>document.querySelector('#tray-next img').alt===itemName(2)&&
        document.querySelector('#tray-next img').src===pieceIcon(2)&&document.documentElement.lang==='zh-CN'));
      assert.ok(await p.evaluate(()=>[...document.images].filter(i=>i.getBoundingClientRect().width>0)
        .every(i=>i.complete&&i.naturalWidth>0)));
      await p.context().close();
      console.log(`Shared art ${device}: 8 tiers, rainbow, 3 skins, 5 shop tabs, 4 cursors and delivery flight`);
    }
    async function towerMotion(viewport,isMobile=false){
      const p=await open(viewport,{...legacy,board:[]},isMobile,isMobile?2:1);
      await endless(p);
      await p.waitForFunction(()=>Math.abs(camRadius-camTargetRadius)<.04);
      const result=await p.evaluate(()=>{
        if(devicePixelRatio>1){
          camRadius=camTargetRadius*=.78;setCameraFromSpherical();camera.updateMatrixWorld();
        }
        const cells=freePlots();
        const spreads=cells.filter(c=>(rowOf(c)+colOf(c))%2===0);
        const plots=[...spreads,...cells.filter(c=>!spreads.includes(c))].slice(0,8).sort((a,b)=>a-b);
        const towers=plots.map((cell,i)=>{
          const r=rowOf(cell),c=colOf(cell);
          placeItemMesh(r,c,i+1,false);return board[r][c];
        });
        const draws=()=>{renderer.render(scene,camera);return renderer.info.render.calls;};
        const snapshot=()=>{draws();return renderer.domElement.toDataURL().split(',')[1];};
        const poseState=rig=>{
          const flatten=node=>[...node.position.toArray(),...node.quaternion.toArray(),...node.scale.toArray()];
          return JSON.stringify([flatten(rig),...Object.values(rig.userData.parts).map(flatten)]);
        };
        const position=tower=>{
          const v=tower.mesh.position.clone();v.y+=.36;v.project(camera);
          return [Math.round((v.x+1)*renderer.domElement.width/2),Math.round((1-v.y)*renderer.domElement.height/2)];
        };
        const rigOf=tower=>tower.mesh.userData.visual;
        const anchors=towers.map(t=>[...t.mesh.position.toArray(),...t.mesh.userData.hit.position.toArray()].join(','));
        const drawLimit=draws();
        idleT=0;
        tickIdle(.16);
        const idle=snapshot(),rest=towers.map(t=>poseState(rigOf(t)));
        tickIdle(.47);
        const follow=snapshot(),moving=towers.map((t,i)=>poseState(rigOf(t))!==rest[i]);
        const poseAt=(t,now)=>{
          const {r,c}=t.mesh.userData;
          ShopVisuals.pose(rigOf(t),t.tier,now+(r*7+c)*.19,now,true);
          return poseState(rigOf(t));
        };
        const idleAtAttack=towers.map(t=>poseAt(t,idleT+.15));
        const attackBaseline=snapshot();
        startRaidWave();
        spawnRaidBatch({cadence:1});
        const target=raidImps[0];
        target.spawnsAt=battleTime;
        target.hp=500;
        const fired=[];
        for(const tower of towers){
          towers.forEach(t=>t.ready=t===tower?0:Infinity);
          const {r,c}=tower.mesh.userData;
          target.r=r+.42;target.c=c+.19;worldPosition(target);
          fireTowers();
          const stamp=rigOf(tower).userData.strikeAt===idleT&&tower.ready===classicCombat.time+TrialCombat.rules[tower.tier].cool;
          fired.push(stamp&&classicCombat.shots.some(s=>s.target===target&&s.tier===tower.tier));
        }
        tickIdle(.15);
        const attack=snapshot(),attacked=towers.map((t,i)=>poseState(rigOf(t))!==idleAtAttack[i]);
        tickIdle(.9);
        const reset=towers.every(t=>{
          const rig=rigOf(t),actual=poseState(rig);
          delete rig.userData.strikeAt;
          return Object.keys(rig.userData.parts).length<=3&&poseAt(t,idleT)===actual;
        });
        const anchored=towers.every((t,i)=>[...t.mesh.position.toArray(),...t.mesh.userData.hit.position.toArray()].join(',')===anchors[i]);
        towers.forEach(t=>ShopVisuals.pose(rigOf(t),t.tier,1,idleT,false));
        const frozen=towers.map((t,i)=>{
          const rig=rigOf(t),still=poseState(rig);
          ShopVisuals.strike(rig,idleT,.19,.42);ShopVisuals.pose(rig,t.tier,2,idleT+.17,false);
          return poseState(rig)===still&&rig.position.lengthSq()===0&&rig.scale.x===1&&rig.rotation.y===0;
        });
        return {idle,follow,attack,attackBaseline,points:towers.map(position),moving,fired,attacked,anchored,frozen,reset,
          draws:drawLimit,nearest:towers.map(t=>rigOf(t).children[0].material.map.magFilter===THREE.NearestFilter)};
      });
      const name=isMobile?'mobile':'desktop';
      for(const key of ['moving','fired','attacked','frozen','nearest'])assert.deepEqual(result[key],Array(8).fill(true),`${name} ${key}`);
      assert.ok(result.anchored&&result.reset);
      assert.ok(result.draws>0,`${name} no WebGL draws`);
      const pixels={};
      for(const key of ['idle','follow','attack']){
        const buffer=Buffer.from(result[key],'base64');
        fs.writeFileSync(path.join(output,`towers-${name}-${key}.png`),buffer);
        assert.ok(palette(buffer)>34);
        pixels[key]=PNG.sync.read(buffer);
      }
      const attackBaseline=PNG.sync.read(Buffer.from(result.attackBaseline,'base64'));
      for(const [i,[x,y]] of result.points.entries()){
        assert.ok(x>0&&y>0&&x<pixels.idle.width&&y<pixels.idle.height,`${name} T${i+1} offscreen`);
        const radius=isMobile?25:22;
        assert.ok(changedPixels(pixels.idle,pixels.follow,x,y,radius)>6,`${name} T${i+1} idle pixels`);
        assert.ok(changedPixels(attackBaseline,pixels.attack,x,y,radius)>8,`${name} T${i+1} attack pixels`);
      }
      console.log(`T1-T8 ${name}: idle, real shots, reduced motion and rendered frames (${result.draws} draws)`);
      await p.context().close();
    }
    const game=await open({width:1366,height:768});
    const home=await game.locator('#home-scenery canvas').screenshot({path:path.join(output,'stage2-home.png')});
    assert.ok(palette(home)>30);
    assert.equal(await game.evaluate(()=>coins),211);
    await endless(game);
    await frame(game);
    await game.waitForFunction(()=>document.querySelector('.hero-body').naturalWidth===48&&
      document.querySelector('#game-title img').naturalWidth===48);
    const art=await game.evaluate(()=>{
      const road=scenery.getObjectByName('Battle path').material.map;
      const props=[1,2].map(tier=>ShopVisuals.item(tier).children[0].material.map.image.width);
      return [battleMap.id,road.image.width,road.magFilter===THREE.NearestFilter,props,
        document.querySelector('#game-title img').naturalWidth,actorFrames.customer[0].naturalWidth,
        ClassicArt.actor('imp').skin,particleMaps.pixelHit.image.width,
        new Set(['calm','nervous','scared','trembling'].map(fear=>keeperFrames[fear])).size];
    });
    assert.deepEqual(art,[0,32,true,[64,64],48,64,'skeleton',24,4]);
    const woodland=await game.screenshot({path:path.join(output,'stage2-woodland.png')});
    assert.ok(palette(woodland)>45);
    await mergePair(game);
    const empty=await game.evaluate(()=>freePlots().find(c=>colOf(c)>1&&colOf(c)<5&&rowOf(c)>0));
    const rc=await game.evaluate(c=>[rowOf(c),colOf(c)],empty);
    const click=await game.evaluate(([r,c])=>screenPoint(cellPos(r,c).add(new THREE.Vector3(.44,0,.40))),rc);
    await game.mouse.click(click.x,click.y);
    assert.equal(await game.evaluate(([r,c])=>!!board[r][c],rc),true);
    const before=await game.evaluate(()=>boardPieces().map(p=>p.tier).sort());
    const wave=await game.evaluate(()=>{
      for(let i=0;i<350;i++)tickRaid(.05);
      const preview=raidImps.find(imp=>imp.el?.dataset.arrival&&!imp.el.hidden);
      const excluded=!preview||!activeEnemies().includes(preview);
      for(let i=0;i<1500&&!(battleWave===1&&!raid);i++)tickRaid(.05);
      return {excluded,complete:battleWave===1&&!raid,hp:hero.hp,coins,balance:workshop.balance};
    });
    assert.ok(wave.excluded&&wave.complete&&wave.hp>0&&wave.coins===211&&wave.balance>=24,JSON.stringify(wave));
    await game.locator('#raid-banner[data-kind="victory"]').waitFor();
    const continued=await game.evaluate(async()=>{
      const focus=document.getElementById('btn-reset-view');focus.focus();
      const time=battleTime;
      await new Promise(resolve=>setTimeout(resolve,550));
      return {running:battleTime>time,focus:document.activeElement===focus,dialog:!!activeDialog()};
    });
    assert.deepEqual(continued,{running:true,focus:true,dialog:false});
    await seeded(game,()=>game.evaluate(()=>{swapEndlessMap();saveGame();}));
    assert.deepEqual(await game.evaluate(()=>[battleMap.id,board[0].length,board.length,TD.classicMaps[1].width,TD.classicMaps[1].height]).then(([id,w,h,mw,mh])=>[id,w===mw,h===mh]),[1,true,true]);
    assert.equal(await game.locator('#canvas-wrapper').evaluate(el=>el.classList.contains('pixel-woodland')),false);
    assert.deepEqual(await game.evaluate(()=>boardPieces().map(p=>p.tier).sort()),before);
    await game.waitForFunction(()=>Math.abs(camRadius-camTargetRadius)<.04);
    await frame(game);
    const board=await game.locator(canvasSelector).screenshot({path:path.join(output,'stage2-board.png')});
    assert.ok(palette(board)>45);
    await game.reload();await endless(game);
    assert.equal(await game.evaluate(()=>battleMap.id),1);
    assert.equal(await game.evaluate(()=>JSON.parse(localStorage.getItem('haunted-shop-save-v1')).coins),211);
    assert.deepEqual(await game.evaluate(()=>boardPieces().map(p=>p.tier).sort()),before);
    await game.locator('#btn-modes').click();
    await seeded(game,()=>startLevel(game,6));
    assert.equal(await game.evaluate(()=>battleMap.id),3);
    await mergePair(game);
    await game.evaluate(()=>saveGame());
    await game.context().close();

    const boss=await open({width:1440,height:900},{...legacy,raidWave:4});
    await endless(boss);
    const bossProof=await boss.evaluate(()=>{
      for(const cell of freePlots())placeItemMesh(rowOf(cell),colOf(cell),8,false);
      const before=Object.values(salvage.tools).reduce((a,b)=>a+b,0);
      startRaidWave();
      tickRaid(.05);
      const max=raidImps.find(imp=>imp.kind==='boss')?.hp;
      for(let i=0;i<800&&raid;i++)tickRaid(.05);
      return {max,won:!raid&&endlessWaveCleared,tools:Object.values(salvage.tools).reduce((a,b)=>a+b,0)-before,
        cover:!mapVeil.hidden&&battleMap.id===0&&!canPlay()};
    });
    assert.deepEqual(bossProof,{max:800,won:true,tools:1,cover:true});
    await boss.locator('#map-veil').waitFor({state:'hidden'});
    assert.ok(await boss.evaluate(()=>battleMap.id!==0&&
      battleMap.id===JSON.parse(localStorage.getItem('haunted-shop-save-rebuild-v2')).battleMapId&&canPlay()));
    const from=await boss.evaluate(()=>battleMap.id);
    await boss.evaluate(()=>{startMapTransition(swapEndlessMap,performance.now());backToModes();});
    await boss.reload();await endless(boss);
    assert.notEqual(await boss.evaluate(()=>battleMap.id),from);
    const reduced=await boss.evaluate(()=>battleMap.id);
    await boss.emulateMedia({reducedMotion:'reduce'});
    assert.ok(await boss.evaluate(id=>{
      startMapTransition(swapEndlessMap,performance.now());
      return mapVeil.hidden&&battleMap.id!==id&&canPlay();
    },reduced));
    await boss.context().close();
    await towerMotion({width:1440,height:900});
    await towerMotion({width:390,height:844},true);
    await buildingTargets({width:1440,height:900},false);
    await buildingTargets({width:320,height:568},true);
    await residentTargets({width:1440,height:900},false);
    await residentTargets({width:390,height:844},true);
    await sharedArtwork({width:1440,height:900},false);
    await sharedArtwork({width:390,height:844},true);
    const entryPhone=await open({width:320,height:568},legacy,true);
    await endless(entryPhone);
    await houseFrame(entryPhone);
    await walkFromHouse(entryPhone);
    await entryPhone.emulateMedia({reducedMotion:'reduce'});
    await walkFromHouse(entryPhone);
    await entryPhone.context().close();
    assert.deepEqual(errors,[]);
    console.log(`Stage 2: board interaction, wave, boss, remap and save passed (${output})`);
    if(stage===2)return;

    const altar=await open({width:1366,height:768});
    await endless(altar);
    const initial=await altar.evaluate(()=>{
      const cell=freePlots()[0];
      placeItemMesh(rowOf(cell),colOf(cell),2,false);
      return {pieces:boardPieces().length,coins,hp:hero.hp,energy:hero.energy};
    });
    async function offeringDraft(){
      const {r,c}=await altar.evaluate(()=>boardPieces().find(p=>p.tier===2));
      const point=await boardPoint(altar,r,c,true);
      await altar.mouse.click(point.x,point.y);
      await altar.locator('#td-offering').click();
      await altar.locator('#offering-overlay').waitFor();
      assert.match(await altar.locator('#offering-recipe').textContent(),/95% chance/);
      assert.ok(await altar.locator('#offering-art img').evaluate(img=>img.src===pieceIcon(2)));
    }
    await offeringDraft();
    await altar.keyboard.press('Escape');
    await waitDialogClosed(altar,'#offering-overlay');
    assert.equal(await altar.evaluate(()=>document.activeElement.id),'td-offering');
    assert.equal(await altar.evaluate(()=>boardPieces().length),initial.pieces);
    await altar.evaluate(()=>{clearSelRing();selected=null;});
    await offeringDraft();
    await altar.evaluate(()=>{window.qaRandom=Math.random;Math.random=()=>.999;});
    await altar.locator('#offering-confirm').click();
    await altar.evaluate(()=>{Math.random=window.qaRandom;});
    assert.deepEqual(await altar.evaluate(()=>[boardPieces().length,preparedOffering,coins]),[initial.pieces-1,0,initial.coins]);
    await altar.evaluate(()=>{
      const cell=freePlots()[0];placeItemMesh(rowOf(cell),colOf(cell),2,false);
    });
    await offeringDraft();
    await seeded(altar,()=>altar.locator('#offering-confirm').click());
    assert.deepEqual(await altar.evaluate(()=>[boardPieces().length,preparedOffering,coins]),[initial.pieces-2,2,initial.coins]);
    await altar.reload();await endless(altar);
    assert.equal(await altar.evaluate(()=>preparedOffering),2);
    await altar.locator('#shopkeeper').click();
    assert.deepEqual(await altar.evaluate(()=>[preparedOffering,coins,hero.hp,hero.energy]),
      [0,initial.coins,initial.hp+1,initial.energy+20]);
    await altar.reload();await endless(altar);
    assert.deepEqual(await altar.evaluate(()=>[preparedOffering,coins,hero.hp,hero.energy]),
      [0,initial.coins,initial.hp+1,initial.energy+20]);
    await altar.waitForFunction(()=>raidAudio?.state==='running');
    const audio=await altar.evaluate(()=>{
      const evidence=[];
      const original=TowerAudio.hit;
      try{
        resetRaid(30);startRaidWave();tickRaid(.05);
        const imp=raidImps[0],before=imp.hp;
        battleTime=imp.spawnsAt;
        imp.progress=-.25;pathPosition(imp);
        const plot=freePlots().find(cell=>TD.distance(cell,battleMap.path[0],battleMap)===1);
        placeItemMesh(rowOf(plot),colOf(plot),1,false);
        TowerAudio.hit=(ctx,tier)=>{evidence.push([tier,battleTime,imp.hp]);return original(ctx,tier);};
        fireTowers();
        const shot=classicCombat.combat.effects.find(s=>s.tier===1&&s.target===imp);
        const start=shot.start;
        const silent=evidence.length===0;
        for(let i=0;i<3;i++)tickRaid(.05,combatNow,false);
        const landed=evidence.find(([tier])=>tier===1);
        return {silent,landed,start:start/1000,before,extra:evidence.filter(([tier])=>tier===1).length};
      }finally{TowerAudio.hit=original;}
    });
    assert.ok(audio.silent&&audio.landed?.[1]>audio.start&&audio.landed[2]===audio.before-4.5&&audio.extra===1,JSON.stringify(audio));
    await altar.context().close();
    assert.deepEqual(errors,[]);
    console.log('Stage 3: offering cancel/fail/craft/restore/deliver and actual impact audio passed');
    if(stage===3)return;

    const fast=await open({width:390,height:844},{
      ...legacy,levels:{unlocked:16,stars:{1:3,2:3,3:3,4:3,5:3}}
    },true);
    await fast.locator('#mode-blitz').tap();
    assert.equal(await fast.locator('[data-speed="1"]').getAttribute('aria-pressed'),'true');
    for(const rate of [2,3]){
      const button=fast.locator(`[data-speed="${rate}"]`);
      const {width,height}=await button.boundingBox();
      assert.ok(width>=44&&height>=44);
      await button.tap();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
    }
    await fast.screenshot({path:path.join(output,'blitz-speed-mobile.png')});
    const parity=await fast.evaluate(()=>{
      const previous=Math.random;
      function snapshot(rate){
        let seed=7541;
        Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
        startChallenge(0);setBattleSpeed(rate);
        for(const cell of freePlots())placeItemMesh(rowOf(cell),colOf(cell),5,false);
        for(let t=0;t<240;t++)stepCombat(100/rate);
        return [Math.round(combatNow),+battleTime.toFixed(5),run.deadline,run.score,hero.hp,
          raidImps.map(g=>[g.kind,+g.hp.toFixed(4),+g.progress.toFixed(5)])];
      }
      try{return [1,2,3].map(snapshot);}finally{Math.random=previous;}
    });
    assert.deepEqual(parity[0],parity[1]);assert.deepEqual(parity[0],parity[2]);
    assert.deepEqual(parity[0].slice(0,3),[24000,24,90000]);
    await fast.evaluate(()=>{
      startChallenge(0);
      for(const cell of freePlots())placeItemMesh(rowOf(cell),colOf(cell),8,false);
      const dialog=document.getElementById('challenge-overlay');
      const observer=new MutationObserver(()=>{
        if(!run.done)return;
        dialog.dataset.testFinished=performance.now();
        observer.disconnect();
      });
      observer.observe(dialog,{attributes:true,attributeFilter:['class']});
    });
    await fast.locator('[data-speed="3"]').tap();
    const fastStarted=await fast.evaluate(()=>({wall:performance.now(),game:combatNow}));

    const blitz=await open({width:1366,height:768});
    await blitz.locator('#mode-blitz').click();
    assert.equal(await blitz.locator('[data-speed="3"]').getAttribute('aria-disabled'),'true');
    const lockedSpeed=await blitz.locator('[data-speed="3"]').boundingBox();
    await blitz.mouse.click(lockedSpeed.x+lockedSpeed.width/2,lockedSpeed.y+lockedSpeed.height/2);
    assert.equal(await blitz.locator('[data-speed="1"]').getAttribute('aria-pressed'),'true');
    const blitzStarted=Date.now();
    await mergePair(blitz);
    const scored=await blitz.evaluate(()=>{
      const before=coins,score=run.score;
      const cell=freePlots()[0],r=rowOf(cell),c=colOf(cell);
      placeItemMesh(r,c,3,false);selected={r,c};disposeTower();
      return [coins-before,run.score-score,board[r][c]===null];
    });
    assert.deepEqual(scored,[0,0,true]);
    await blitz.evaluate(()=>{
      for(const cell of freePlots())placeItemMesh(rowOf(cell),colOf(cell),8,false);
    });

    const desktop=await open({width:1920,height:1080});
    await desktop.locator('#mode-levels').click();
    await desktop.locator('[data-level="11"]').click();
    assert.match(await desktop.locator('#challenge-dialog-content').textContent(),/Survive 120s and clear at least 2 waves/);
    assert.equal(await desktop.locator('.star-targets-title').textContent(),'Stars by HP at victory');
    assert.deepEqual(await desktop.locator('.star-targets > *').allTextContents(),
      ['1 star','1–4','2 stars','5–7','3 stars','8–10']);
    await desktop.locator('#challenge-actions .btn-primary').click();
    assert.match(await desktop.locator('#challenge-limit').textContent(),/120/);
    assert.equal(await desktop.locator('#challenge-stars').textContent(),'HP at victory: 1★ 1–4 · 2★ 5–7 · 3★ 8+');
    await desktop.locator('#map-veil').waitFor({state:'hidden'});
    const liveWhileCrafting=await desktop.evaluate(()=>{
      const first=boardPieces().find(piece=>piece.tier===2);
      selected={r:first.r,c:first.c};openOffering(offeringButton);
      const start=battleTime,open=activeDialog()===offeringDialog;
      for(let i=0;i<5;i++)tickRaid(.05);
      closeOffering();
      return open&&battleTime>start;
    });
    assert.equal(liveWhileCrafting,true);
    const rush=await desktop.evaluate(()=>{
      itemGroup.clear();board=newBoard();
      const before=raidNextAt-battleTime,deadline=run.deadline;
      const advance=now=>{for(let i=0;i<20;i++)tickRaid(.05,now,false);};
      advance(deadline-31000);
      const normal=before-(raidNextAt-battleTime);
      const beforeRush=raidNextAt-battleTime;
      advance(deadline-4000);
      const urgent=beforeRush-(raidNextAt-battleTime);
      startRaidWave();tickRaid(.05,deadline-4000);
      const spacing=raidImps[1].arrivesAt-raidImps[0].arrivesAt;
      const imp=raidImps[0],speed=imp.speed,progress=imp.progress;
      imp.spawnsAt=battleTime;
      advance(deadline-4000);
      return {normal,urgent,spacing,movement:(imp.progress-progress)/speed};
    });
    assert.ok(Math.abs(rush.normal-1)<.0001&&Math.abs(rush.urgent-1.7)<.0001&&
      Math.abs(rush.spacing-.62/1.7)<.0001&&Math.abs(rush.movement-1.35)<.0001,JSON.stringify(rush));
    await desktop.evaluate(()=>{run.deadline=combatNow+9000;});
    await desktop.locator('#challenge-hud.clock-urgent').waitFor();
    await desktop.screenshot({path:path.join(output,'timed-level-rush.png')});
    await desktop.evaluate(()=>tickChallenge(run.deadline));
    assert.match(await desktop.locator('#challenge-dialog-content').textContent(),/Time is up/);
    assert.equal(await desktop.locator('[data-copy="starsEarned"]').count(),0);
    assert.equal(await desktop.evaluate(()=>mode),'levels');
    await desktop.locator('#challenge-actions .btn').last().click();
    const difficulties=await desktop.evaluate(()=>{
      const rng=Math.random, results={};
      const resultLine=key=>document.querySelector(`#challenge-dialog-content [data-copy="${key}"]`)?.textContent??null;
      function finishAnimation(){
        for(let i=0;i<5&&mergeInProgress;i++){
          const queue=animQueue;animQueue=[];
          queue.forEach(t=>{if(!t.update(.1))animQueue.push(t);});
        }
      }
      function deployBudget(){
        while(workshop.balance>=12&&freePlots().length)buyItem();
        for(let i=0;i<25;i++){
          const empty=freePlots();
          if(empty.length&&workshop.balance>=12&&run.moves!==0){
            const cell=empty.reduce((a,b)=>TD.distance(a,battleMap.path[4],battleMap)<
              TD.distance(b,battleMap.path[4],battleMap)?a:b);
            buyItem(cell);
          }
          const groups=[1,2,3].map(tier=>boardPieces().filter(x=>x.tier===tier));
          const pair=groups.find(x=>x.length>=3)||(!empty.length&&groups.find(x=>x.length>=2));
          if(pair){doMerge(pair[0].r,pair[0].c,pair[1].r,pair[1].c);finishAnimation();}
          if(!pair&&(!empty.length||workshop.balance<12||run.moves===0))break;
        }
      }
      function defend(level,policy){
        lastLevelMaps=[];
        Math.random=()=>.01;
        startChallenge(level);finishMapTransition();
        if(policy==='active')deployBudget();
        else if(policy==='poor'){
          for(const item of boardPieces())removeFromScene(board[item.r][item.c].mesh);
          board=newBoard();
        }
        const start=run.deadline-run.seconds*1000;
        for(let i=0;i<10000&&!run.done;i++){
          const now=run.seconds?start+i*50:performance.now();
          if(run.seconds&&now>=run.deadline)tickChallenge(now);
          else {
            const previous=raid;
            tickRaid(.05,now);
            if(policy==='active'&&previous&&!raid&&!run.done)deployBudget();
          }
        }
        const result={hp:hero.hp,done:!!run.done,waves:run.cleared,
          outcome:run.done?document.getElementById('challenge-dialog-title').textContent:null,
          earned:resultLine('starsEarned'),hpLine:resultLine('victoryHp')};
        document.querySelector('#challenge-overlay').classList.remove('show');syncGameDialog();
        return result;
      }
      try{
        for(const policy of ['idle','poor','active'])results[policy]=defend(1,policy);
        results.late=defend(16,'active');
        results.timed=defend(11,'active');
        startChallenge(11);finishMapTransition();
        hero.hp=5;run.cleared=timedWaveMinimum(11);
        tickChallenge(run.deadline);
        results.replay=[resultLine('starsEarned'),resultLine('victoryHp'),JSON.parse(localStorage.getItem(SAVE_KEY)).levels.stars[11]];
        document.querySelector('#challenge-overlay').classList.remove('show');syncGameDialog();
        startEndless(true);
        document.querySelector('#decree-overlay').classList.remove('show');syncGameDialog();
        for(let i=0;i<12&&hero.hp>0;i++){
          raidNextAt=battleTime+.05;
          const target=battleWave+1;
          for(let j=0;j<1400&&hero.hp>0;j++){
            tickRaid(.05);
            if(battleWave===target&&!raid)break;
          }
        }
        results.endlessHp=hero.hp;
        return results;
      }finally{Math.random=rng;}
    });
    console.log(`Difficulty: ${JSON.stringify(difficulties)}`);
    assert.ok(difficulties.active.done&&difficulties.active.hp>0&&/cleared/i.test(difficulties.active.outcome));
    assert.ok(difficulties.idle.done&&difficulties.idle.hp===0&&/failed/i.test(difficulties.idle.outcome));
    assert.ok(difficulties.poor.done&&difficulties.poor.hp===0&&/failed/i.test(difficulties.poor.outcome));
    assert.ok(difficulties.timed.done&&difficulties.timed.hp>0&&/cleared/i.test(difficulties.timed.outcome));
    assert.ok(difficulties.late.done&&difficulties.late.hp>0&&/cleared/i.test(difficulties.late.outcome));
    assert.equal(difficulties.active.earned,'3 of 3 stars');
    assert.equal(difficulties.idle.earned,null);
    assert.equal(difficulties.poor.earned,null);
    assert.equal(difficulties.timed.earned,'3 of 3 stars');
    assert.equal(difficulties.late.earned,'3 of 3 stars');
    assert.equal(difficulties.late.hpLine,'HP remaining: 10 / 10');
    assert.deepEqual(difficulties.replay,['2 of 3 stars','HP remaining: 5 / 10',3]);
    assert.equal(difficulties.endlessHp,0);
    await desktop.context().close();

    for(const [width,height,mobile] of [[1920,1080,false],[1366,768,false],[390,844,true],[320,568,true],[844,390,true]]){
      const p=await open({width,height},legacy,mobile);
      const name=`${width}x${height}`;
      const poster=await p.screenshot({path:path.join(output,`${name}-home.png`)});
      assert.ok(palette(poster)>40);
      const home=p.locator('#mode-blitz');
      const rect=await home.boundingBox();
      assert.ok(rect.y+rect.height<=height,`modes below fold: ${name}`);
      await p.locator('#language-switch').click();
      assert.match(await p.locator('#mode-title').textContent(),/闹鬼/);
      if(mobile){
        await p.locator('#mode-levels').click();
        await p.locator('[data-level="1"]').click();
        assert.equal(await p.locator('.star-targets-title').textContent(),'星级条件：通关时剩余生命');
        assert.deepEqual(await p.locator('.star-targets > *').allTextContents(),
          ['1 星','1–2','2 星','3–4','3 星','5–10']);
        const briefing=await p.locator('#challenge-dialog').boundingBox();
        assert.ok(briefing.y>=0&&briefing.y+briefing.height<=height,`star brief clipped: ${name}`);
        if(width===320)await p.screenshot({path:path.join(output,`${name}-star-targets.png`)});
        await p.locator('#challenge-actions .btn-primary').click();
        await p.locator('#map-veil').waitFor({state:'hidden'});
        const starHud=p.locator('#challenge-stars');
        assert.equal(await starHud.textContent(),'通关生命：1 星 1–2 · 2 星 3–4 · 3 星 5+');
        assert.ok(await starHud.evaluate(el=>el.scrollWidth===el.clientWidth&&el.getBoundingClientRect().bottom<=innerHeight));
        await frame(p);
        if(width===320)await p.screenshot({path:path.join(output,`${name}-star-hud.png`)});
        await p.locator('#btn-modes').click();
      }
      await endless(p);
      assert.equal(await p.locator('#challenge-stars').isVisible(),false);
      await frame(p);
      const q=await p.locator(canvasSelector).boundingBox();
      assert.ok(q.x>=0&&q.x+q.width<=width&&q.y+q.height<=height,JSON.stringify({name,q}));
      assert.ok(await p.evaluate(()=>{
        const controls=document.getElementById('camera-controls').getBoundingClientRect();
        return ['raid-left','shopkeeper','rotate-hint'].every(id=>{
          const element=document.getElementById(id);
          if(!element.getClientRects().length)return true;
          const other=element.getBoundingClientRect();
          return controls.left>=other.right||controls.right<=other.left||
            controls.top>=other.bottom||controls.bottom<=other.top;
        });
      }),`camera controls cover HUD: ${name}`);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      const pixels=await p.locator(canvasSelector).screenshot({path:path.join(output,`${name}-canvas.png`)});
      assert.ok(palette(pixels)>45);
      const boardSnapshot=await p.screenshot({path:path.join(output,`${name}-battle.png`)});
      assert.ok(palette(boardSnapshot)>45);
      assert.equal(await p.locator('#rotate-hint').isVisible(),mobile&&height>width);
      const initialRadius=await p.evaluate(()=>camTargetRadius);
      if(mobile&&width===390){
        const session=await p.context().newCDPSession(p);
        const x=q.x+q.width*.49,y=q.y+q.height*.47;
        const touch=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y,id])=>({x,y,id}))});
        await touch('touchStart',[[x-16,y,1],[x+16,y,2]]);
        await touch('touchMove',[[x-46,y+15,1],[x+46,y+15,2]]);
        await touch('touchEnd',[]);
        assert.ok(await p.evaluate(r=>camTargetRadius<r&&Math.abs(camTargetZ)>.15,initialRadius),'pinch and pan');
      }else if(!mobile){
        const x=q.x+q.width*.43,y=q.y+q.height*.76;
        await p.mouse.move(x,y);await p.mouse.wheel(0,-186);
        await p.waitForFunction(r=>camTargetRadius<r,initialRadius);
        await p.mouse.down();await p.mouse.move(x+45,y+12,{steps:5});await p.mouse.up();
        assert.ok(await p.evaluate(()=>Math.abs(camTargetX)>.15));
      }
      await p.locator('#btn-reset-view').click();
      await p.waitForFunction(()=>Math.abs(camRadius-camTargetRadius)<.08&&Math.abs(camX)<.08);
      await frame(p);
      await p.locator('#btn-modes').click();
      if(await p.evaluate(()=>SHOP_OPEN)){
        await p.locator('#open-shop').click();
        await p.locator('#shop-tab-items').click();
        await p.locator('.shop-good[data-rarity="legendary"] .shop-price').waitFor();
        await p.screenshot({path:path.join(output,`${name}-shop.png`)});
        await p.keyboard.press('Escape');
        await waitDialogClosed(p,'#shop-overlay');
        assert.equal(await p.evaluate(()=>document.activeElement.id),'open-shop');
      }
      if(width===1920){
        await endless(p);
        const entries=new Set();
        for(let id=0;id<12;id++){
          const proof=await p.evaluate(id=>{
            const map=TD.classicMaps[id];battleMap=map;resetBoard();loadStructures();enterBoard();
            const trail=scenery.getObjectByName('Battle path');
            const pads=tileMeshes.filter(tile=>tile.userData.pad);
            const terrain=!!scenery.getObjectByName('Terrain island')&&!scene.getObjectByName('Shop floor');
            const hidden=tileMeshes.length===map.cells.length&&tileMeshes.every(tile=>!tile.material.visible);
            const routed=!!trail&&trail.geometry.index.count>map.path.length*6;
            const round=pads.length===map.build.length-map.structures.length&&
              pads.every(tile=>tile.userData.pad.geometry.type==='LatheGeometry');
            const visual=[trail?.material.color.getHex(),scenery.userData.plot];
            startRaidWave();tickRaid(.01);
            const imp=raidImps[0];
            const trees=scenery.children.filter(mesh=>mesh.name.startsWith('Kenney pine'));
            const forest=map.id===7||map.id===8?trees.length===0:
              trees.length>0&&trees.every(mesh=>mesh.isInstancedMesh&&mesh.geometry.index.count>500&&mesh.material.map.image?.complete);
            const house=scenery.getObjectByName('Monster house'),start=plotPos(map.path[0]);
            const facing=new THREE.Vector3(0,0,1).applyQuaternion(house.quaternion);
            const attached=house.position.distanceTo(entranceProp())<.001&&
              facing.dot(start.clone().sub(house.position).normalize())>.999;
            const textured=house.children.some(mesh=>mesh.material.map?.magFilter===THREE.NearestFilter);
            return {terrain,hidden,routed,round,forest,visual,attached,textured,theme:house.userData.theme,
              arrival:imp.el.dataset.arrival,active:activeEnemies().includes(imp)};
          },id);
          assert.ok(proof.terrain&&proof.hidden&&proof.routed&&proof.round&&proof.forest&&proof.attached&&proof.textured&&
            proof.arrival==='house'&&!proof.active,JSON.stringify({id,proof}));
          await houseFrame(p);
          entries.add(proof.theme);
          const theme={0:'woodland-road',1:'graveyard',2:'manor-gatehouse',5:'red-castle',7:'crystal-cave'}[id];
          if(theme){
            await p.waitForFunction(()=>Math.abs(camRadius-camTargetRadius)<.04);
            const shot=await p.locator(canvasSelector).screenshot({path:path.join(output,`${theme}.png`)});
            assert.ok(palette(shot)>45,theme);
            await walkFromHouse(p);
          }
        }
        assert.deepEqual([...entries].sort(),['castle','cave','grave','manor','road']);
      }
      assert.deepEqual(errors,[]);
      console.log(`Matrix: ${name} HUD, home, framing, controls and shop passed`);
      await p.context().close();
    }
    await blitz.locator('#challenge-overlay').waitFor({timeout:105000});
    assert.ok(Date.now()-blitzStarted>=89000);
    assert.match(await blitz.locator('#challenge-dialog-title').textContent(),/Blitz complete/);
    assert.ok(await blitz.evaluate(()=>mode==='blitz'&&run.done&&!defeatedShopkeeper&&challengeProgress.blitzBest>320));
    const fastResult=await fast.evaluate(()=>{
      const before=run.score;activateTool(HauntedShop.byId.time);
      const dialog=document.getElementById('challenge-overlay');
      return {done:!!run.done,combatNow,hero:hero.hp,postDeadlineScore:run.score-before,
        wall:Number(dialog.dataset.testFinished)};
    });
    assert.ok(fastResult.done&&fastResult.hero>0&&fastResult.postDeadlineScore===0&&Math.abs(fastResult.combatNow-90000)<.05);
    assert.ok(fastResult.wall-fastStarted.wall>28000&&fastResult.wall-fastStarted.wall<37000,JSON.stringify({fastResult,fastStarted}));
    assert.deepEqual(errors,[]);
    await fast.context().close();
    await blitz.context().close();
    console.log(`Stage 4: real ${Math.round((Date.now()-blitzStarted)/1000)}s Blitz, five viewports, 12 map entries, zero console errors (${output})`);
  }finally{
    if(browser)await browser.close();
    server.close();
    server.closeAllConnections();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
