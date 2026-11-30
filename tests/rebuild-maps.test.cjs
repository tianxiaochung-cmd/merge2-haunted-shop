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

test('offering recipes keep the specified odds, losses and reward caps',()=>{
  assert.equal(TD.offeringRecipe(1,5),null);
  for(const [tier,chance,hp] of [[2,.95,1],[3,.95,1],[4,.90,1],[5,.90,2],[6,.85,2],[8,.85,2]]){
    const recipe=TD.offeringRecipe(tier,20);
    assert.deepEqual([recipe.chance,recipe.hp,recipe.coins,recipe.energy],[chance,hp,25,25]);
    assert.equal(TD.craftOffering(recipe,()=>chance-.0001),true);
    assert.equal(TD.craftOffering(recipe,()=>chance),false);
  }
});

test('eight hit cues are short and simultaneous fire cannot stack unbounded',()=>{
  const audio=load('tower-audio.js','TowerAudio');
  const sounds=[];
  const param=()=>({setValueAtTime(value){this.initial=value;},exponentialRampToValueAtTime(){}});
  const ctx={state:'running',currentTime:0,destination:{},
    createGain(){return {gain:param(),connect(){return this;},disconnect(){}};},
    createOscillator(){
      return {frequency:param(),connect(){return this;},disconnect(){},start(){},
        stop(end){sounds.push([this.type,this.frequency.initial,+(end-ctx.currentTime).toFixed(3)]);}};
    }
  };
  for(let tier=1;tier<=8;tier++){
    ctx.currentTime=tier;
    assert.equal(audio.hit(ctx,tier),true);
    assert.equal(audio.hit(ctx,tier),false);
  }
  assert.equal(new Set(sounds.map(s=>s.join())).size,8);
  assert.ok(sounds.every(([, ,duration])=>duration>=.04&&duration<=.13));
  assert.equal(audio.hit(ctx,1),true);
  assert.equal(audio.hit(ctx,2),false);
  ctx.currentTime+=.05;
  assert.equal(audio.hit(ctx,2),true);
});
