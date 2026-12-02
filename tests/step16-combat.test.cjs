const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({});
for (const file of ['td.js','trial-combat.js','trial.js'])
  vm.runInContext(readFileSync(join(__dirname,'..',file),'utf8'),ctx);
const {HauntedDefense:TD,TrialCombat:C,HauntedTrial:Trial} = ctx;
const path = Array.from({length:16},(_,i)=>i);
function fight(profile,map={width:20,path,slow:[]}){
  const s = {map,time:0,enemies:[],worldTargets:[],targetIds:new Set(),board:new Map(),kills:0,shots:[]};
  const combat = C.create(s,cell=>s.board.get(cell),profile);
  const range = new Map(), perks = new Map();
  let id = 0;
  const add = (kind,progress,hp=100,speed=0,pos=TD.routePoint(map,progress))=>{
    const e={id:++id,kind,progress,hp,speed,slow:[],...pos};s.enemies.push(e);return e;
  };
  const tower = (tier,cell,bonus=0,mod={})=>{
    const p={tier,id:++id,ready:0};s.board.set(cell,p);range.set(cell,C.rules[tier].reach+bonus);perks.set(cell,mod);return p;
  };
  const start = () => combat.start(c=>range.get(c),c=>perks.get(c));
  const until = (ms,fire=true)=>{
    for(;s.time<ms;){
      s.time+=50; s.shots.length=0;
      combat.advanceStep(e=>{e.escaped=true;});
      if (fire) start();
    }
  };
  return {s,combat,add,tower,start,until};
}

test('T1 locks the original target and tests cast range at 150 ms',()=>{
  const f=fight(), p=f.tower(1,2), a=f.add('imp',3), b=f.add('imp',2.5);
  f.start(); a.c=3.51;
  f.until(150);
  assert.deepEqual([a.hp,b.hp,p.ready],[100,100,1000]);
  f.until(1150);
  assert.equal(b.hp,95.5);
});

test('T2 and T8 lock angles, prioritize stronger simultaneous wind and cannot refresh it',()=>{
  const f=fight();
  const t8=f.tower(8,1), t2=f.tower(2,2);
  t2.ready=100;
  const a=f.add('boss',3), b=f.add('elite',2.5), c=f.add('flying',.9);
  f.start(); f.until(350);
  assert.deepEqual([a.hp,b.hp,c.hp],[24,88,100]);
  assert.equal(a.wind.amount,.20); assert.equal(b.wind.amount,.55);
  assert.equal(b.wind.immune,3950);
  t8.ready=400; f.s.targetIds.add(b.id); f.until(750);
  assert.equal(b.hp,16); assert.equal(b.wind.immune,3950);
  const g=fight();
  g.tower(8,3);
  const original=g.add('imp',5), other=g.add('imp',4);
  g.start(); original.c=1; g.until(350,false);
  assert.deepEqual([original.hp,other.hp],[100,92]);
});

test('T4 sweeps through moving and stationary enemies, but neither misses to the side nor repeats',()=>{
  const f=fight(); f.tower(4,1);
  const lead=f.add('boss',3.9), follower=f.add('elite',2), miss=f.add('imp',2.5,100,0,{r:.28,c:2.5});
  const moving=f.add('flying',1.2,100,1.8);
  f.start(); f.until(500,false);
  assert.deepEqual([lead.hp,follower.hp,miss.hp,moving.hp],[91,91,100,91]);
  assert.equal(f.combat.stats.tiers[3].hits,3);
  const g=fight({}, {width:20,path:[0,1,2,22,42,62],slow:[]});
  g.tower(4,0);
  const aim=g.add('imp',1.5);
  const turning=g.add('flying',1.9,100,4);
  g.s.targetIds.add(aim.id);
  g.start(); g.until(450,false);
  assert.equal(aim.hp,91);
  assert.equal(turning.hp,100);
});

test('T5 five ticks persist out of range; the terminal tick precedes coincident spray',()=>{
  const f=fight(); f.tower(5,1);
  const second=f.tower(5,2); second.ready=3000;
  const overlap=f.tower(5,3);overlap.ready=500;
  const a=f.add('imp',2), late=f.add('flying',5);
  f.start(); f.until(300); late.c=2;
  f.until(850);
  assert.equal(a.poison.at,900);
  assert.equal(a.hp,100);
  assert.equal(late.poison.at,1400);
  f.until(3250); assert.equal(a.hp,88);
  f.until(3300); assert.equal(a.hp,85); assert.equal(a.poison.at,3900);
  a.c=15;f.until(6300,false);assert.equal(a.hp,70);assert.ok(!a.poison);
});

test('T6 pulses at 0.30/0.90/1.50 and 3.30 seconds; removal cancels the rest',()=>{
  const f=fight(); f.tower(6,1);
  const a=f.add('boss',2,800), b=f.add('flying',3.48);
  f.start();
  for (const [ms,hp] of [[250,800],[300,788],[900,776],[1500,764],[3250,764],[3300,752]]){
    f.until(ms);assert.equal(a.hp,hp);
  }
  b.c=5; f.s.board.delete(1); f.until(4500);
  assert.equal(a.hp,752); assert.equal(b.hp,52); assert.equal(f.combat.effects.length,0);
});

test('T7 uses a fixed predicted landing point, no flight collision, and survives source removal',()=>{
  const f=fight(); f.tower(7,1);
  const a=f.add('imp',2.5,100,1), intercept=f.add('imp',1.2), edge=f.add('elite',3.45);
  f.start();
  const shot=f.combat.effects[0];
  assert.equal(shot.center.c,2.75); assert.equal(shot.at,300);
  f.s.board.delete(1); f.until(250,false);
  assert.deepEqual([a.hp,intercept.hp,edge.hp],[100,100,100]);
  a.progress=6; a.c=6;
  f.until(300,false);
  assert.deepEqual([a.hp,intercept.hp,edge.hp],[100,100,85]);
  const g=fight();g.tower(7,1,.5,{radius:.25});
  const overshoot=g.add('imp',3.84,100,3);
  g.start();assert.equal(g.combat.effects[0].center.c,overshoot.c);
  assert.equal(g.combat.effects[0].at,500);assert.equal(g.combat.effects[0].radius,1.4);
  const h=fight();h.tower(7,1);
  const near=h.add('imp',1.3);
  h.start(); assert.equal(h.combat.effects[0].at,200);
  h.until(200,false);assert.equal(near.hp,73);
});

test('equal-cost T7 comparison isolates movement and T6 draft comparison isolates pulse cadence',()=>{
  const fire = (profile,progress,speed,disrupt,map)=>{
    const f=fight(profile,map);
    f.tower(7,0);
    const a=f.add('flying',progress,100,speed), b=f.add('heavy',1.55);
    f.s.targetIds.add(a.id);
    f.start();
    const shot=f.combat.effects[0];
    if(disrupt){f.until(150,false);disrupt(a);}
    f.until(500,false);
    return [shot.at,100-a.hp,100-b.hp];
  };
  assert.deepEqual(fire({throwHead:false},1.6,4),[350,0,15]);
  // The out-of-range projection falls back, but its shorter flight still catches the target.
  assert.deepEqual(fire({},1.6,4),[300,27,15]);
  assert.deepEqual(fire({},1.1,4),[350,27,15]);
  const turn={width:20,path:[0,1,2,22,42,62],slow:[]};
  assert.deepEqual(fire({},1.8,1.8,undefined,turn),[350,27,15]);
  assert.deepEqual(fire({},1.1,4,a=>{a.progress=.2;a.c=.2;a.speed=0;}),[350,0,15]);
  for(const [cool,damage] of [[5000,36],[3000,72]]){
    const f=fight({pulse:cool});f.tower(6,1);
    const boss=f.add('boss',1.5,800);
    f.start(); f.until(5000);
    assert.equal(800-boss.hp,damage);
  }
});

test('T3 exclusivity: 12 bites, 9 counter rounds, release before 5.00s and 7.75s relay',()=>{
  const f=fight(), p=f.tower(3,3), q=f.tower(3,4);
  const host=f.add('heavy',4,250), follower=f.add('imp',3.55,250);
  f.start();assert.equal(f.combat.possession.source,p);assert.equal(q.aim,host);
  f.until(250,false);const hold=f.combat.possession;
  assert.equal(hold.start,250); assert.equal(p.skill,7250); assert.equal(f.combat.enemy(host),false);
  f.until(4750,false);
  assert.equal(host.hp,199); assert.equal(f.combat.stats.counters,9);
  f.until(5050,false); assert.equal(follower.hp,178); assert.equal(f.combat.stats.bites,12);
  f.until(5250,false); assert.ok(!f.combat.possession); assert.ok(f.combat.enemy(host));
  assert.equal(host.hp,199); assert.equal(f.combat.gapUntil,7750);
  f.add('heavy',5,200);f.until(7700,false);assert.ok(!f.combat.possession);
  f.until(7750,false);f.start();assert.equal(f.combat.possession.at,8000);
  f.until(8000,false);assert.equal(f.combat.possession.start-hold.start,7750);
});

test('T3 host retreats around the bend, bites only the rear and stops at contact',()=>{
  const route={width:8,path:[0,1,2,3,11,19,20,21],slow:[]};
  const f=fight(undefined,route); f.tower(3,11);
  const host=f.add('heavy',3.84,250,1), rear=f.add('imp',3.39,250,.05);
  const front=f.add('elite',5.4,250);
  f.start(); f.until(250,false);
  assert.equal(f.combat.possession.host,host);
  const turnedAt=host.progress;
  const rearStart=rear.progress;
  f.until(650,false);
  assert.ok(host.progress<turnedAt);
  assert.ok(Math.abs(turnedAt-host.progress-.06)<1e-8);
  assert.equal(front.hp,250);
  assert.equal(rear.hp,244);
  assert.equal(f.combat.possession.biteAt,650);
  assert.ok(rear.slow.some(s=>s.amount===.20&&s.until===1250));
  assert.ok(rear.progress>rearStart);
  f.until(800,false);
  assert.ok(host.progress<4 && host.r<1); // Follow the corner, not a straight world-space line.
  f.until(1900,false);
  const contact=host.progress;
  assert.ok(Math.abs(contact-rear.progress-.35)<1e-8);
  f.until(2000,false);
  assert.equal(host.progress,contact);
  f.until(5250,false);
  assert.ok(!f.combat.possession);
  f.until(5300,false);
  assert.ok(host.progress>contact && rear.progress>contact-.35);
});

test('T3 reverse movement stops at the route entrance if the rear is cleared',()=>{
  const f=fight(); f.tower(3,1);
  const host=f.add('heavy',.40,250,1), rear=f.add('imp',.16);
  f.start(); f.until(250,false);
  assert.equal(f.combat.possession.host,host);
  rear.hp=0;
  f.until(4400,false);
  assert.deepEqual([host.progress,host.r,host.c,host.escaped],[0,0,0,undefined]);
});

test('low HP host dies once; flying and Boss bypass, elite blocks and resumes without rewind',()=>{
  const f=fight(); f.tower(3,3);
  const host=f.add('heavy',4,12), imp=f.add('imp',3.5,200), elite=f.add('elite',3.55,200,1),
    flyer=f.add('flying',3.3,100,1), boss=f.add('boss',2.9,800,1);
  f.start(); f.until(250,false); assert.equal(f.combat.possession.host,host);
  f.until(700,false); assert.ok(Math.abs(elite.progress-3.75)<1e-8);
  assert.ok(flyer.progress>3.9);
  f.until(750,false);
  assert.equal(host.hp,0); assert.equal(f.s.kills,1);
  assert.ok(!f.combat.possession); assert.ok(elite.progress>3.75);
  f.until(1450,false); assert.ok(boss.progress>=4.3);
  assert.equal(imp.hp,200);
});

test('pending host remains hittable; failed windup has an independent 600 ms retry',()=>{
  const f=fight(); const p=f.tower(3,3);
  const host=f.add('heavy',4), rear=f.add('imp',3.5);
  f.start(); assert.ok(f.combat.enemy(host)); rear.hp=0;
  f.until(250);
  assert.ok(!f.combat.possession); assert.equal(p.retry,850); assert.equal(host.hp,94);
  assert.equal(p.ready,1850);
});

test('active host ignores in-flight damage and poison ages without backlog',()=>{
  const f=fight(); f.tower(3,3);f.tower(7,2);f.tower(4,1+20,1);
  const host=f.add('heavy',3.6,200), rear=f.add('imp',2.7,200);
  host.poison={at:300,until:2700};
  f.start();f.until(350,false);
  assert.equal(host.hp,200);assert.equal(host.poison.at,900);
  assert.ok(rear.hp<200);
  f.until(2700,false);
  assert.equal(host.hp,200);assert.ok(!host.poison);
  f.s.board.delete(3);f.combat.prune();
  assert.ok(f.combat.enemy(host));assert.equal(f.combat.gapUntil,5200);
});

test('world targets use only the old single-target cooldown and never proc',()=>{
  const f=fight();
  const p=f.tower(7,2), resident={type:'resident',id:900,r:0,c:3,hp:100};
  f.s.worldTargets.push(resident);f.s.targetIds.add(resident.id);
  const enemy=f.add('imp',3);
  f.start(); f.until(150,false);
  assert.equal(resident.hp,100-TD.towers[7].damage);assert.equal(enemy.hp,100);
  f.s.targetIds.clear(); f.until(p.ready-50);assert.equal(f.combat.effects.length,0);
});

test('only eligible direct hits receive Last Stand; Crossfire and high plots do not enlarge each other',()=>{
  const f=fight();f.tower(7,11,0,{radius:.25,gate:true});
  const main=f.add('elite',13), edge=f.add('elite',12,100,0,{r:1.39,c:13});
  f.s.targetIds.add(main.id);
  f.start();f.until(350,false);
  assert.deepEqual([main.hp,edge.hp],[66.25,85]);
  const run=Trial.create(1);
  run.choose('defense');
  const high=run.map.high.find(run.available);
  assert.ok(!run.canMark(high));
});

test('pause, shock immunity, deadline and restart use the actual trial clock',()=>{
  const run=Trial.create(2);run.choose('ritual');run.begin();
  run.board.clear();const cell=run.map.build[0];
  run.board.set(cell,{tier:3,id:-1,ready:0});
  const at={r:TD.row(cell,run.map),c:TD.col(cell,run.map)};
  const add=(id,progress)=>({id,kind:'heavy',progress,hp:200,speed:0,slow:[],...at});
  const host=add(100,3), rear=add(101,2);
  run.enemies.push(host,rear);for(let i=0;i<6;i++) run.tick();
  assert.equal(run.combat.possession.host,host);
  run.pause();for(let i=0;i<20;i++) run.tick();assert.equal(run.time,300);run.pause();
  run.energy=100;
  for(const e of run.enemies) if(e!==host)e.hp=0;
  assert.equal(run.shock(),false);assert.equal(run.energy,100);assert.equal(host.hp,200);
  run.time=119950;run.cleared=4;run.tick();
  assert.equal(run.reason,'deadline');assert.ok(!run.combat.possession);
  assert.equal(run.combat.effects.length,0);
  assert.equal(Trial.create(2).combat.gapUntil,0);
});
