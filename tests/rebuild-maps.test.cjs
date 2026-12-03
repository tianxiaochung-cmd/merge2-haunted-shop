const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

function load(name,symbol){
  const file=path.join(__dirname,'..',name);
  return vm.runInNewContext(`${fs.readFileSync(file,'utf8')}\n${symbol}`,{}, {filename:file});
}
const TD=load('td.js','HauntedDefense');

test('moving bodies detour or yield without crossing between frames',()=>{
  const unit=(id,r,c,heading,radius=.26)=>({id,r,c,heading,radius});
  for(const [name,goals] of [
    ['opposite road traffic',t=>[unit(1,0,-2+t,Math.PI/2),unit(2,0,2-t,-Math.PI/2)]],
    ['resident crosses a raider',t=>[unit(1,0,-2+t,Math.PI/2,.34),unit(2,-2+t,0,0)]],
    ['fast raider catches a boss',t=>[unit(1,0,-.7+.4*t,Math.PI/2,.50),unit(2,0,-2+t,Math.PI/2)]]
  ]){
    const update=TD.actorTraffic();
    let last, min=Infinity, offset=0;
    for(let i=0;i<=180;i++){
      const [a,b]=goals(i/30), actual=update([a,b],1/30),p=actual.get(1),q=actual.get(2);
      assert.equal(actual.size,2,name);
      if(last)for(let s=0;s<=1;s+=.1){
        const r=last[0].r+(p.r-last[0].r)*s-last[1].r-(q.r-last[1].r)*s;
        const c=last[0].c+(p.c-last[0].c)*s-last[1].c-(q.c-last[1].c)*s;
        min=Math.min(min,Math.hypot(r,c));
      }
      assert.ok(min>=a.radius+b.radius-.000002,`${name}: ${min}`);
      offset=Math.max(offset,Math.abs(a.r-p.r),Math.abs(b.r-q.r),Math.abs(a.c-p.c),Math.abs(b.c-q.c));
      last=[p,q];
    }
    assert.ok(offset>.1,`${name}: no detour or wait`);
    goals(6).forEach((end,i)=>assert.ok(Math.hypot(last[i].r-end.r,last[i].c-end.c)<.3,`${name}: blocked`));
  }
});

test('a crowded entrance queues extra actors and frees space when actors leave',()=>{
  const update=TD.actorTraffic();
  const bodies=Array.from({length:20},(_,i)=>({id:i,r:0,c:0,heading:0,radius:.5}));
  const initial=update(bodies,0);
  assert.equal(initial.size>1&&initial.size<bodies.length,true);
  const waiting=bodies.find(body=>!initial.has(body.id));
  const after=update([waiting],.1);
  assert.equal(after.get(waiting.id).c,0);
  assert.equal(after.get(waiting.id).r,0);
});

test('classic roads add winding, walkable legs and reserve every off-road cell for building',()=>{
  const directions=new Set(), kinds=new Set();
  for(const map of TD.classicMaps){
    const original=TD.maps[map.id];
    assert.ok(map.path.length>=original.path.length+4);
    assert.equal(map.path[0],original.path[0]);
    assert.equal(new Set(map.path).size,map.path.length);
    assert.ok(map.path.every((cell,i)=>!i||TD.distance(cell,map.path[i-1],map)===1));
    for(let i=original.path.length;i<map.path.length;i++)directions.add(map.path[i]-map.path[i-1]>0?
      (map.path[i]-map.path[i-1]===1?'east':'south'):(map.path[i]-map.path[i-1]===-1?'west':'north'));
    assert.equal(map.build.length+map.path.length,map.width*map.height);
    assert.ok(map.build.every(cell=>!map.pathIndex.has(cell)));
    assert.ok(map.structures.length>=8);
    assert.equal(new Set(map.structures.map(s=>s.cell)).size,map.structures.length);
    for(const site of map.structures){
      kinds.add(site.kind);
      assert.ok(map.buildSet.has(site.cell));
      assert.ok(!map.locks.includes(site.cell)&&!map.expansion.includes(site.cell));
    }
    assert.ok(map.expansion.every(cell=>!original.buildSet.has(cell)));
  }
  assert.equal(directions.size,4);
  for(const kind of ['tree','rocks','graves','cabin','lamppost','pumpkins','scarecrow','bush'])assert.ok(kinds.has(kind),kind);
});

test('battle speed unlocks count completed levels and reward the first five perfect clears',()=>{
  assert.equal(TD.speedCap({1:3,2:3,3:3,4:3,21:3}),1);
  assert.equal(TD.speedCap({1:3,2:3,3:3,4:3,5:2}),2);
  assert.equal(TD.speedCap({1:3,2:3,3:3,4:3,5:3}),3);
  assert.equal(TD.speedCap(Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,1]))),3);
});

test('recycling returns only half of actual funding, capped by tier, to the original wallets',()=>{
  for(const [tier,paid,local,expected] of [
    [2,0,0,[0,0]],[1,10,0,[5,0]],[2,18,9,[4,5]],
    [1,20,10,[2,3]],[8,4000,4000,[0,640]],[0,0,0,[0,0]]
  ]){
    const result=TD.recycleValue(tier,{paid,local});
    assert.deepEqual([result.coins,result.salvage],expected);
    assert.ok(result.coins<=paid-local&&result.salvage<=local);
  }
});

test('all maps add a walkable lead-in without moving the original road or plots',()=>{
  for(const map of TD.maps){
    assert.equal(map.leadIn,1.5);
    const [a,b]=map.path, entry=TD.routePoint(map,-map.leadIn), start=TD.routePoint(map,0);
    assert.equal(Math.hypot(entry.r-start.r,entry.c-start.c),1.5);
    assert.equal((entry.r-start.r)*(TD.row(b,map)-start.r)+(entry.c-start.c)*(TD.col(b,map)-start.c),-1.5);
  }
});

test('new enemy families rotate through existing wave slots without changing Boss or elite timing',()=>{
  const seen=new Set();
  for(let rank=1;rank<=4;rank++){
    for(let wave=1;wave<=10;wave++){
      const kinds=TD.wavePlan(wave,rank).flat();
      kinds.forEach(kind=>{
        seen.add(kind);
        const stats=TD.enemy(kind,wave,rank);
        assert.ok(stats.hp>0&&stats.speed>0&&stats.coins>0&&stats.damage>0);
      });
      assert.equal(kinds.length,Math.min(7,wave+4)+Math.floor((wave-1)/3)+rank-1+
        Number(wave%5===0||wave>=9));
      assert.equal(kinds.includes('boss'),wave%5===0);
      assert.equal(kinds.includes('elite'),wave>=9&&wave%5!==0);
    }
  }
  for(const kind of ['cat','raven','skeleton','zombie','scarecrow','specter','vampire'])assert.ok(seen.has(kind),kind);
});

test('four distinct residents can roam around and through the field without walking on the road',()=>{
  const seen=new Set();
  for(const map of [...TD.maps,...TD.classicMaps]){
    const nodes=TD.residentRoutes(map);
    const door=TD.routePoint(map,-map.leadIn-1.12),entry=TD.routePoint(map,0);
    const reachable=new Set([nodes[0]]);
    for(const node of reachable)for(const next of node.neighbors)reachable.add(next);
    const across=(axis,size)=>Math.max(...nodes.map(n=>n[axis]))-Math.min(...nodes.map(n=>n[axis]))>=size-1;
    assert.ok(across('r',map.height)&&across('c',map.width)&&reachable.size>60,`Map ${map.id}: route does not span the field`);
    assert.ok(nodes.some(n=>n.r>=1&&n.r<map.height-1&&n.c>=1&&n.c<map.width-1),
      `Map ${map.id}: residents can only circle the outside`);
    for(const n of nodes){
      assert.ok(n.neighbors.length);
      for(const next of n.neighbors){
        assert.equal(Math.hypot(n.r-next.r,n.c-next.c),.5);
        for(const t of [0,.25,.5,.75,1]){
          const r=n.r+(next.r-n.r)*t,c=n.c+(next.c-n.c)*t;
          assert.ok(!map.path.some(cell=>Math.abs(r-TD.row(cell,map))<.5&&Math.abs(c-TD.col(cell,map))<.5),
            `Map ${map.id}: NPC edge crosses a road tile`);
          assert.ok(Array.from({length:21},(_,i)=>i/20).every(s=>
            Math.hypot(r-door.r-(entry.r-door.r)*s,c-door.c-(entry.c-door.c)*s)>=.6),
            `Map ${map.id}: NPC edge crosses the monster entrance`);
        }
      }
    }
    const roster=TD.residentPlan(map);
    assert.equal(new Set(roster.map(s=>s.kind)).size,4);
    const starts=TD.residentStarts(nodes,map);
    assert.equal(starts.length,4);
    assert.ok(starts.some(n=>n.r>=1&&n.r<map.height-1&&n.c>=1&&n.c<map.width-1));
    for(const spec of roster){
      seen.add(spec.kind);assert.ok(spec.hp>=20&&spec.hp<=40&&spec.coins>=5&&spec.coins<=15);
    }
  }
  assert.equal(seen.size,7);
});

test('towers track the leading in-range enemy unless manually assigned',()=>{
  const first={x:1,z:0,progress:4,hp:10},last={x:0,z:1,progress:7,hp:10};
  const far={x:3,z:0,progress:12,hp:10},structure={x:1.5,z:0,hp:30};
  assert.equal(TD.towerTarget([first,far,last],null,0,0,1.5),last);
  assert.equal(TD.towerTarget([],null,0,0,2),null);
  assert.equal(TD.towerTarget([last],structure,0,0,1.5),structure);
  assert.equal(TD.towerTarget([last],structure,0,0,1),last);
  assert.equal(TD.towerTarget([first,last],first,0,0,1.5),first);
  structure.hp=0;
  assert.equal(TD.towerTarget([last],structure,0,0,1),last);
});

test('each battlefield reserves reachable, distinct building sites with three payout types',()=>{
  for(const map of TD.maps){
    assert.equal(map.structures.length,3,`map ${map.id}`);
    assert.equal(new Set(map.structures.map(s=>s.cell)).size,3);
    assert.equal(new Set(map.structures.map(s=>s.reward.type)).size,3);
    for(const site of map.structures){
      assert.ok(!map.cells.includes(site.cell)&&site.cell>=0&&site.cell<map.width*map.height);
      assert.ok(map.build.some(cell=>!map.locks.includes(cell)&&TD.distance(site.cell,cell,map)===1));
      if(site.reward.type==='plot')assert.ok(site.hp>=100&&site.hp<=200);
      if(site.reward.type==='coins')assert.ok(site.hp>=30&&site.hp<=60&&site.reward.value>=10&&site.reward.value<=30);
    }
  }
});

test('opening waves raise pressure without inflating the Boss or rewards',()=>{
  assert.deepEqual([1,2,3].map(w=>TD.wavePlan(w,1).flat().length),[5,6,7]);
  assert.equal(TD.wavePlan(3,1).flat().includes('heavy'),true);
  assert.equal(TD.wavePlan(1,4).flat().length,8);
  assert.equal(TD.wavePlan(5,4).flat().filter(kind=>kind==='boss').length,1);
  const imp=TD.enemy('imp',1,1),boss=TD.enemy('boss',5,4);
  assert.deepEqual([imp.hp,+imp.speed.toFixed(2),imp.coins],[31,1.21,4]);
  assert.deepEqual([boss.hp,boss.speed,boss.coins],[800,.5,200]);
  assert.equal(TD.enemy('flying',2,1).hp,48);
  assert.equal(TD.enemy('heavy',3,1).hp,107);
  assert.equal(TD.enemy('imp',1,4).hp,59);
  assert.equal(TD.enemy('heavy',5,4).hp,175);
});

test('only the Castle map override changes Boss health, not other stats or enemies',()=>{
  const [castle,graveyard,highway]=[9,1,6].map(id=>TD.maps[id]);
  const boss=TD.enemy('boss',5,4);
  const tuned=TD.enemy('boss',5,4,castle);
  assert.deepEqual([tuned.hp,tuned.maxHp],[334,334]);
  assert.deepEqual({...tuned,hp:800,maxHp:800,slow:[...tuned.slow]},
    {...boss,slow:[...boss.slow]});
  for(const map of [graveyard,highway])assert.deepEqual(TD.enemy('boss',5,4,map),boss);
  assert.deepEqual(TD.enemy('elite',6,4,castle),TD.enemy('elite',6,4));
});

test('leaking a wave cannot farm a completion bonus or timed objective progress',()=>{
  assert.deepEqual(Array.from([0,2,3,5],kills=>{
    const {reward,qualified}=TD.waveSettlement(kills,5,kills*4,false);
    return [reward,qualified];
  }),[[0,false],[10,false],[37,true],[47,true]]);
  assert.equal(TD.waveSettlement(5,5,20,true).reward,53);
});

test('only configured levels use a deadline; final rush intensifies and backs off after extra time',()=>{
  const {levels,pace}=load('levels.js','({levels:LEVELS,pace:finalRush})');
  assert.deepEqual(Array.from(levels.flatMap((level,i)=>level.seconds?[[i+1,level.seconds].join(':')]:[])),
    // Same timed levels; limits widened for the raised mid/late raider HP (STEP14 §2.3.0).
    ['10:135','11:120','13:140','15:160','17:170','18:150','20:260']);
  assert.ok(levels.every(l=>Boolean(l.moves)!==Boolean(l.seconds)));
  for(const [left,speed,cadence] of [[Infinity,1,1],[30001,1,1],[30000,1.12,1.2],
    [15000,1.22,1.4],[5000,1.35,1.7],[15001,1.12,1.2],[0,1,1]]){
    const p=pace(left);
    assert.deepEqual([p.speed,p.cadence],[speed,cadence]);
  }
});

test('level stars use progressively higher HP thresholds across all 20 levels',()=>{
  const rank=load('levels.js','levelStars');
  const ranksByBand=[
    [0,1,1,2,2,3,3,3,3,3,3],
    [0,1,1,1,2,2,3,3,3,3,3],
    [0,1,1,1,1,2,2,2,3,3,3],
    [0,1,1,1,1,1,2,2,2,3,3]
  ];
  for(let level=1;level<=20;level++){
    assert.deepEqual(Array.from({length:11},(_,hp)=>rank(level,hp)),ranksByBand[Math.floor((level-1)/5)],`level ${level}`);
  }
});

test('12 maps have continuous roads and distinct, usable build masks',()=>{
  const sizes=[[9,5,19],[7,7,20],[8,6,21],[7,7,17],[10,5,18],[8,7,16],
    [10,5,16],[8,6,15],[7,8,14],[8,8,15],[8,7,14],[9,7,13]];
  assert.equal(TD.maps.length,sizes.length);
  TD.maps.forEach((map,id)=>{
    const [w,h,n]=sizes[id];
    assert.deepEqual([map.width,map.height,map.build.length],[w,h,n],`map ${id}`);
    assert.ok(map.cells.length<w*h,`map ${id} exposes a full rectangle`);
    assert.equal(new Set(map.path).size,map.path.length);
    assert.equal(new Set(map.cells).size,map.cells.length);
    assert.equal(map.cells.length,map.path.length+map.build.length);
    assert.ok(map.cells.every(c=>c>=0&&c<w*h));
    assert.ok(map.build.every(c=>!map.pathIndex.has(c)));
    assert.ok(map.path.slice(1).every((c,i)=>TD.distance(c,map.path[i],map)===1));
    assert.ok(map.slow.every(c=>map.pathIndex.has(c)));
    assert.ok(map.high.every(c=>map.build.includes(c)&&!map.locks.includes(c)));
    assert.ok(map.locks.every(c=>map.build.includes(c)));
    assert.ok(n-map.locks.length>=10);
  });
});

test('level draw bands, T8 chance and Boss defaults survive the rebuild',()=>{
  for(const [i,level] of [1,6,11,16].entries()){
    const first=TD.chooseMap(level,-1,()=>0);
    assert.equal(first.id,3*i);
    assert.equal(TD.chooseMap(level,first.id,()=>0).id,3*i+1);
    const pool=TD.pool(level,first);
    assert.equal(pool.length,[3,5,7,8][i]);
    assert.equal(pool.reduce((n,p)=>n+p.w,0),100);
    if(i===3)assert.equal(pool[7].w,2);
    const locks=new Set(first.locks);
    const shift=TD.blockedPlots(first,locks,new Set(),new Set(),5,()=>0);
    assert.ok(first.build.length-locks.size-shift.blocks.length+shift.opens.length>=10);
    assert.ok(shift.blocks.every(c=>!first.high.includes(c)));
  }
  assert.equal(TD.enemy('boss',5).hp,800);
  assert.equal(TD.vitals({}).hp,10);
});

test('legacy pieces migrate by relative position without displacing direct matches',()=>{
  const old={width:6,height:6},next=TD.maps[0];
  const legacy={coins:81,heroHp:7,board:[{r:0,c:0,tier:3},{r:0,c:2,tier:2},{r:5,c:5,tier:1}]};
  const input=JSON.stringify(legacy);
  const plan=TD.layoutPieces(legacy.board,old,next,[1,3]);
  assert.equal(JSON.stringify(plan),JSON.stringify({
    placed:[{r:0,c:3,tier:2},{r:0,c:1,tier:3}],overflow:[{r:5,c:5,tier:1}]
  }));
  assert.equal(JSON.stringify(legacy),input);
});

test('offering rewards increase with the value of the two towers and old charge is preserved',()=>{
  assert.equal(TD.offeringRecipe(1),null);
  for(const [tier,chance,hp,coins,energy] of [[2,.95,1,14,20],[3,.95,1,28,25],[4,.90,2,52,30],
    [5,.90,2,90,35],[6,.85,3,125,40],[7,.85,3,150,45],[8,.85,4,180,50]]){
    const recipe=TD.offeringRecipe(tier);
    assert.deepEqual([recipe.chance,recipe.hp,recipe.coins,recipe.energy],[chance,hp,coins,energy]);
    assert.equal(TD.craftOffering(recipe,()=>chance-.0001),true);
    assert.equal(TD.craftOffering(recipe,()=>chance),false);
  }
  assert.equal(TD.vitals({heroEnergy:25}).energy,25);
  assert.equal(TD.vitals({heroEnergy:45}).energy,45);
  assert.equal(TD.vitals({heroEnergy:999}).energy,0);
});

test('eight hit cues are short and simultaneous fire cannot stack unbounded',()=>{
  const audio=load('tower-audio.js','TowerAudio');
  const sounds=[];
  const param=()=>({setValueAtTime(value){this.initial=value;},exponentialRampToValueAtTime(){}});
  const ctx={state:'running',currentTime:0,destination:{},
    createGain(){return {gain:param(),connect(){return this;},disconnect(){}};},
    tones:[],
    createOscillator(){
      const tone={frequency:param(),connect(){return this;},disconnect(){},start(){},
        stop(end){this.end=end;sounds.push([this.type,this.frequency.initial,+(end-ctx.currentTime).toFixed(3)]);}};
      this.tones.push(tone);return tone;
    }
  };
  for(let tier=1;tier<=8;tier++){
    ctx.currentTime=tier;
    assert.equal(audio.hit(ctx,tier),true);
    assert.equal(audio.hit(ctx,tier),false);
    ctx.tones.at(-1).onended();
  }
  assert.equal(new Set(sounds.map(s=>s.join())).size,8);
  assert.ok(sounds.every(([, ,duration])=>duration>=.04&&duration<=.13));
  assert.equal(audio.hit(ctx,1,3),true);
  assert.equal(audio.hit(ctx,2,3),true);
  assert.equal(audio.hit(ctx,3,3),false);
  assert.equal(sounds.at(-1)[2],.025);
  ctx.currentTime+=.1;
  ctx.tones.slice(-2).forEach(tone=>tone.onended());
  assert.equal(audio.hit(ctx,3,3),true);
});
