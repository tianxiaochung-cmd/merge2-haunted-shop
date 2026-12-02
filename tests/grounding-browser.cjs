const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {PNG}=require(process.env.PNG_MODULE||'pngjs');

const output=fs.mkdtempSync(path.join(os.tmpdir(),'haunted-grounding-'));
const root=path.join(__dirname,'..');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png',
  '.svg':'image/svg+xml','.wav':'audio/wav','.ogg':'audio/ogg','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/favicon.ico')return res.writeHead(204).end();
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const url=page=>`http://127.0.0.1:${server.address().port}/${page}.html`;

// Independent world-space geometry and ray checks, run on the rigs actually drawn.
function inspect(rigs,scenery,pads=[]){
  const box=new THREE.Box3(), ray=new THREE.Raycaster(),origin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0);
  const surfaces=['Battle path','Road verge','Terrain island'].map(name=>scenery.getObjectByName(name));
  return rigs.map(({kind,body,shadow,ground,flying,geometry,resident})=>{
    const root=body.getWorldPosition(new THREE.Vector3());
    const solids=geometry?[geometry]:[];
    if(!geometry)body.traverseVisible(mesh=>{if(mesh.isMesh)solids.push(mesh);});
    box.makeEmpty();
    solids.forEach(mesh=>box.expandByObject(mesh,true));
    const s=shadow?.getWorldPosition(new THREE.Vector3())??root;
    ray.set(origin.set(s.x,2,s.z),down);
    const surface=ray.intersectObjects(resident?surfaces.concat(pads):surfaces,false)[0];
    const floor=ground??surface?.point.y;
    return {kind,flying:!!flying,surface:ground===undefined?surface?.object.name:'plot',
      feet:box.min.y-floor,shadow:s.y-floor,opacity:shadow?.material.opacity,
      casts:solids.some(mesh=>mesh.castShadow),x:s.x,z:s.z,y:s.y,
      radius:shadow?.getWorldScale(new THREE.Vector3()).x,
      under:Math.hypot(root.x-s.x,root.z-s.z)};
  });
}

function check(rows){
  assert.ok(rows.some(r=>r.surface==='Battle path') && rows.some(r=>r.surface==='Terrain island'),JSON.stringify(rows));
  assert.equal(rows.filter(r=>r.surface==='plot').length,8);
  for(const r of rows){
    assert.ok(r.flying?r.feet>=.16:Math.abs(r.feet)<.015,`${r.kind} feet: ${JSON.stringify(r)}`);
    assert.ok(r.shadow>.001&&r.shadow<.025,`${r.kind} shadow: ${JSON.stringify(r)}`);
    assert.ok(r.casts,`${r.kind} has no light-casting geometry`);
    if(r.flying)assert.ok(r.under<.001,JSON.stringify(r));
  }
  const flying=rows.find(r=>r.flying),walker=rows.find(r=>r.kind==='imp');
  assert.ok(flying.opacity>0&&flying.opacity<walker.opacity,JSON.stringify(rows));
}

function flightFalloff(rig,root,scenery,pose,read){
  const {x,y,z}=root.position, floor=BattleScenery.groundAt(scenery,x,z);
  const period=rig.frames?7:5;
  const samples=[Math.PI*.5/period,Math.PI*1.5/period].map(time=>{
    root.position.y=floor;
    pose(rig,0,time,true,true);
    TrialActors.ground(rig,root,floor);
    return read([{kind:'flying',body:rig.body,shadow:rig.shadow,flying:true}],scenery)[0];
  });
  root.position.y=y;pose(rig,0,0,false,false);
  return samples;
}

function checkFlight([high,low]){
  assert.ok(high.feet>low.feet+.02,JSON.stringify([high,low]));
  assert.ok(high.radius<low.radius&&high.opacity<low.opacity,JSON.stringify([high,low]));
  assert.ok(Math.abs(high.y-low.y)<.001&&high.under<.001&&low.under<.001,JSON.stringify([high,low]));
}

async function classic(p,tap){
  await p.addInitScript(()=>{
    localStorage.setItem('haunted-shop-save-v1',JSON.stringify({coins:211,board:[],lockedCells:[]}));
  });
  await p.goto(url('classic'));
  await tap('#mode-endless');
  if(await p.locator('#decree-overlay').isVisible())await tap('.decree-card:first-child');
  await p.locator('#map-veil').waitFor({state:'hidden'});
  await p.evaluate(()=>{
    window.groundQA=[];
    resetRaid(Infinity);startRaidWave();
    raid.batches[0]=['imp','flying','heavy','elite','raven','zombie','boss'];
    spawnRaidBatch({cadence:1});
    for(const [i,actor] of raidImps.entries()){
      actor.spawnsAt=actor.arrivesAt=battleTime;actor.progress=2+i*1.4;pathPosition(actor);
      actor.el.hidden=false;
    }
    const kinds=[1,2,3,4,5,6,7,8];
    for(const [i,cell] of buildPlots().slice(0,kinds.length).entries()){
      const r=rowOf(cell),c=colOf(cell);
      if(board[r][c])removeFromScene(board[r][c].mesh);
      const mesh=placeItemMesh(r,c,kinds[i],false),pad=tilesByPlot.get(cell).userData.pad;
      groundQA.push({kind:`T${kinds[i]}`,mesh,ground:pad.position.y+.06});
    }
    drawBattle();tickIdle(0);
  });
  const {rows,flight}=await p.evaluate(({inspectSource,flightSource})=>{
    const read=(0,eval)(inspectSource);
    const actors=[...raidImps,...residents].filter(a=>a.actor.visible);
    const pads=tileMeshes.map(tile=>tile.userData.pad).filter(Boolean);
    const rows=read(actors.map(a=>({kind:a.kind,body:a.rig.body,shadow:a.rig.shadow,resident:a.resident,
      flying:['raven','flying'].includes(a.kind)})),scenery,pads);
    const towers=read(groundQA.map(({kind,mesh,ground})=>({
      kind,body:mesh.userData.visual,geometry:mesh.userData.visual.children[0],shadow:mesh.getObjectByName('Ground contact shadow'),ground
    })),scenery);
    const imp=raidImps.find(imp=>imp.kind==='flying');
    return {rows:rows.concat(towers),flight:(0,eval)(flightSource)(imp.rig,imp.actor,scenery,ClassicArt.poseActor,read)};
  },{inspectSource:`(${inspect})`,flightSource:`(${flightFalloff})`});
  check(rows);
  checkFlight(flight);
  return rows;
}

async function trial(p,tap){
  await p.goto(url('trial'));
  await p.locator('#cards button').first().waitFor();
  await p.evaluate(()=>{
    const create=HauntedTrial.create, actor=TrialActors.create, classicActor=ClassicArt.actor,
      item=ShopVisuals.item, build=BattleScenery.build;
    const camera=TrialCamera.create,qa=window.groundQA={rigs:[],towers:new Map()};
    TrialCamera.create=(...args)=>{
      qa.camera=args[0];
      return qa.view=camera(...args);
    };
    TrialActors.create=kind=>{const rig=actor(kind);qa.rigs.push({kind,rig});return rig;};
    ClassicArt.actor=kind=>{const rig=classicActor(kind);qa.rigs.push({kind,rig});return rig;};
    ShopVisuals.item=tier=>{const rig=item(tier);qa.towers.set(tier,rig);return rig;};
    BattleScenery.build=(...args)=>{qa.scenery=build(...args);return qa.scenery;};
    HauntedTrial.create=level=>{
      const run=create(level), begin=run.begin;
      qa.run=run;
      run.begin=()=>{
        if(!begin())return false;
        run.tick=()=>{};
        ['imp','flying','heavy','elite','boss'].forEach((kind,i)=>{
          const progress=2+i*1.4;
          run.enemies.push({id:1000+i,kind,progress,speed:0,hp:100,maxHp:100,slow:[],
            ...HauntedDefense.routePoint(run.map,progress)});
        });
        qa.cells=run.map.build.filter(run.available).slice(0,8);
        qa.cells.forEach((cell,i)=>run.board.set(cell,{id:2000+i,tier:i+1,lastFire:-Infinity}));
        return true;
      };
      return run;
    };
  });
  await tap('#levels button:nth-child(2)');
  await tap('#cards button:has-text("Opening order")');
  await tap('#primary');
  await p.waitForFunction(()=>groundQA.towers.has(8)&&groundQA.rigs.some(a=>a.kind==='boss'));
  const {rows,flight}=await p.evaluate(({inspectSource,flightSource})=>{
    const read=(0,eval)(inspectSource);
    const {scenery,rigs,towers,cells,run}=groundQA;
    const actors=rigs.filter(({rig})=>rig.model.parent&&rig.model.visible);
    const pads=scenery.parent.children.filter(mesh=>mesh.geometry?.type==='CylinderGeometry');
    const rows=read(actors.map(({kind,rig})=>({kind,body:rig.body,shadow:rig.shadow,
      resident:rig.model.children.some(child=>child.name==='Friendly resident badge'),
      flying:['raven','flying'].includes(kind)||rig.frames})),scenery,pads);
    const towerRows=read([...towers].filter(([tier,body])=>body.parent?.visible&&cells[tier-1]!==undefined).map(([tier,body])=>{
      const cell=cells[tier-1];
      return {kind:`T${tier}`,body,geometry:body.children[0],shadow:body.parent.getObjectByName('Ground contact shadow'),
        ground:run.map.high.includes(cell)?.16:.06};
    }),scenery);
    const {rig}=actors.find(a=>a.kind==='flying');
    return {rows:rows.concat(towerRows),flight:(0,eval)(flightSource)(rig,rig.model,scenery,TrialActors.pose,read)};
  },{inspectSource:`(${inspect})`,flightSource:`(${flightFalloff})`});
  check(rows);
  checkFlight(flight);
  return rows;
}

async function closeup(p,mode,rows,filename){
  const {x,z}=rows.find(r=>r.kind==='flying');
  await p.evaluate(({mode,x,z})=>{
    if(mode==='classic'){
      camX=camTargetX=x;camZ=camTargetZ=z;
      camRadius=camTargetRadius=4.7;camTheta=camTargetTheta=.86;camPhi=camTargetPhi=-.17;
      setCameraFromSpherical();
    }else{
      const {view,camera}=groundQA;
      view.zoom(.54);
      const field=document.getElementById('field'),unit=camera.top*2/camera.zoom/field.clientHeight;
      const pitch=Math.atan2(9.1,field.clientHeight<420?19:16);
      const center=camera.position.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()),21);
      view.pan((center.x-x)/unit,(center.z-z)/unit*Math.cos(pitch));
      view.orbit(21,-47);
    }
  },{mode,x,z});
  const canvas=p.locator(mode==='classic'?'#canvas-wrapper canvas':'#battle');
  const pixels=PNG.sync.read(await canvas.screenshot({path:filename}));
  const colors=new Set();
  for(let i=0;i<pixels.data.length;i+=40){
    const [r,g,b]=pixels.data.subarray(i,i+3);
    colors.add(`${r>>3}.${g>>3}.${b>>3}`);
  }
  assert.ok(colors.size>50,`${mode} close-up canvas is blank`);
}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    for(const [mode,run] of [['classic',classic],['trial',trial]]){
      for(const [width,height,hasTouch] of [[1440,900,false],[844,390,true]]){
        const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch,reducedMotion:'reduce'});
        const p=await context.newPage(),errors=[];
        try{
          p.on('pageerror',e=>errors.push(e.message));
          p.on('console',m=>{if(m.type()==='error')errors.push(`${m.text()} ${m.location().url}`);});
          p.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
          const tap=selector=>hasTouch?p.locator(selector).tap():p.locator(selector).click();
          const rows=await run(p,tap);
          await p.screenshot({path:path.join(output,`${mode}-${width}x${height}.png`)});
          await closeup(p,mode,rows,path.join(output,`${mode}-${width}x${height}-close.png`));
          assert.deepEqual(errors,[]);
          console.log(`${mode} ${width}x${height}: ${rows.length} world-space checks, 0 console errors`);
        }finally{await context.close();}
      }
    }
    console.log(`Screenshots: ${output}`);
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
