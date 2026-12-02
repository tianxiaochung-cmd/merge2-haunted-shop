const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTrial}=require('./step14-trial.test.cjs');

test('a fast attacker slows behind a leader without overtaking or occupying the entrance together',()=>{
  const run=loadTrial().create(0);
  run.choose('ritual');
  run.board.clear();
  assert.ok(run.begin());
  const seen=new Set();
  let minimum=Infinity, followed=false;
  for(let i=0;i<720&&run.state==='battle';i++){
    run.tick();
    const [leader,follower]=[...run.enemies].sort((a,b)=>a.id-b.id);
    if(leader&&!seen.has(leader.id)){
      seen.add(leader.id);
      leader.speed=.94;
    }
    if(!follower)continue;
    follower.speed=2.1;
    minimum=Math.min(minimum,Math.hypot(leader.c-follower.c,leader.r-follower.r));
    assert.ok(leader.progress>follower.progress,'the follower passed its leader');
    followed ||= leader.progress>0 && leader.progress-follower.progress<.85;
  }
  assert.ok(minimum>=.55,`center-to-center separation fell to ${minimum}`);
  assert.ok(followed,'never exercised adaptive following');
  assert.equal(run.waveResults[0]?.wave,1,'queue did not drain');
});
