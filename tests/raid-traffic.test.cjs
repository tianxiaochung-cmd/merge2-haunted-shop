const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const ctx=vm.createContext({});
for(const file of ['td.js','trial-combat.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);
const {HauntedDefense:TD,TrialCombat:C}=ctx;

test('a fast attacker slows behind a leader without overtaking or occupying the entrance together',()=>{
  const map=TD.classicMaps[1], entry=-map.leadIn-1.1;
  const run={map,time:0,enemies:[],board:new Map(),targetIds:new Set(),shots:[]};
  const combat=C.create(run,()=>undefined,{queue:true,moving:()=>true});
  const unit=(id,kind,speed)=>({id,kind,speed,progress:entry,hp:100,slow:[],...TD.routePoint(map,entry)});
  const leader=unit(1,'imp',.94), follower=unit(2,'imp',2.1);
  run.enemies.push(leader);
  assert.ok(!TD.raidEntryOpen(run.enemies,follower,entry));
  let minimum=Infinity, followed=false;
  for(;run.time<60000&&!follower.escaped;run.time+=50){
    if(run.enemies.length===1&&TD.raidEntryOpen(run.enemies,follower,entry))run.enemies.push(follower);
    combat.advanceStep(e=>{e.escaped=true;});
    if(run.enemies.length!==2||leader.escaped)continue;
    minimum=Math.min(minimum,Math.hypot(leader.c-follower.c,leader.r-follower.r));
    assert.ok(leader.progress>follower.progress,'the follower passed its leader');
    followed ||= leader.progress>0 && leader.progress-follower.progress<.85;
  }
  assert.ok(minimum>=.55,`center-to-center separation fell to ${minimum}`);
  assert.ok(followed,'never exercised adaptive following');
  assert.ok(leader.escaped&&follower.escaped,'queue did not drain');
});
