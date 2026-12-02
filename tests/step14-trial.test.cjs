const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');

function loadTrial(globals = {}, revision, transformTrial = source => source) {
  const ctx = vm.createContext(globals);
  const files=['td.js','trial-combat.js','trial.js'];
  if(revision){
    try { execFileSync('git',['cat-file','-e',`${revision}:trial-combat.js`],{cwd:__dirname,stdio:'ignore'}); }
    catch { files.splice(1,1); }
  }
  for (const file of files) {
    const source = revision ? execFileSync('git',['show',`${revision}:${file}`],{cwd:join(__dirname,'..'),encoding:'utf8'}) :
      readFileSync(join(__dirname, '..', file), 'utf8');
    vm.runInContext(file === 'trial.js' ? transformTrial(source) : source, ctx, { filename: file });
  }
  return ctx.HauntedTrial;
}
module.exports = { loadTrial };
if (require.main === module) {
  const trial = loadTrial();
  const open = run => run.map.build.filter(cell => !run.board.has(cell));
  test('opening coins buy two pieces at full price without free placements',()=>{
    const run=trial.create(0);
    run.choose('ritual');
    assert.equal(run.coins,24);
    assert.equal(run.place(open(run)[0],'free'),false);
    assert.ok(run.place(open(run)[0],'buy'));
    assert.ok(run.place(open(run)[0],'buy'));
    assert.deepEqual([run.coins,run.cap,run.paid,run.board.size],[0,2,2,5]);
    assert.equal(run.place(open(run)[0],'buy'),false);
  });
  test('only the first takedown of a resident slot pays, even when it respawns as another resident',()=>{
    const TD={};
    const run=loadTrial(TD).create(0);
    TD.HauntedDefense.residentRebirth=()=>({kind:'zombie',hp:40,coins:15});
    const cat=run.worldTargets.find(e=>e.kind==='cat'), slot=cat.slot, originalId=cat.id;
    run.choose('ritual');run.begin();
    // Keep an invulnerable-to-this-fixture wave alive so the battle clock reaches respawn.
    run.enemies.push({id:-1,kind:'heavy',progress:2,speed:0,hp:100000,slow:[],
      ...TD.HauntedDefense.routePoint(run.map,2)});
    const opening=run.coins;
    run.selectTargets([cat.id]);
    assert.equal(run.combat.hit(cat,cat.hp,1),true);
    assert.equal(run.combat.hit(cat,1,1),false);
    assert.equal(run.coins,opening+5);
    run.tick();
    while(run.time<cat.respawnAt) run.tick();
    assert.equal(cat.slot,slot);
    assert.notEqual(cat.id,originalId);
    assert.equal(cat.kind,'zombie');
    const before=run.coins;
    assert.ok(run.selectTargets([cat.id]));
    assert.ok(run.combat.hit(cat,cat.hp,1));
    assert.equal(run.coins,before);
    assert.deepEqual(Array.from(run.ledger.filter(e=>e.kind==='residentBounty'),e=>e.delta),[5]);
  });
  test('raid bounties pay once at player kill, including the final boss and shock damage',()=>{
    const run=trial.create(1);
    run.choose('ritual');run.begin();
    const kills=[['imp',5],['flying',8],['heavy',10],['elite',20],['boss',200]];
    for (const [i,[kind,coins]] of kills.entries()){
      const enemy={id:-1-i,kind,hp:3,progress:2,speed:0,slow:[]};
      const before=run.coins;
      assert.ok(run.combat.hit(enemy,1,1));
      assert.equal(run.coins,before);
      assert.ok(run.combat.hit(enemy,2,kind==='boss'?undefined:1));
      assert.equal(run.coins,before+coins);
      assert.equal(run.combat.hit(enemy,1,1),false);
      assert.equal(run.coins,before+coins);
    }
    // A follower's counterattack on a possessed host isn't a player kill.
    assert.ok(run.combat.hit({id:-6,kind:'imp',hp:1,progress:2},1,0,true));
    assert.deepEqual(Array.from(run.ledger.filter(e=>e.kind==='raidBounty'),e=>e.delta),[5,8,10,20,200]);
  });
  test('the fixed opening budget can clear the first trial wave without card benefits or orders',()=>{
    const {trialOpening}=require('./opening-replay.cjs');
    const result=trialOpening(trial);
    assert.equal(result.length,27);
    assert.ok(result.every(row=>row.advanced&&row.perfect));
  });
  test('fixed Castle replay gains a limited set of wins without changing the other maps', () => {
    const {matrix}=require('./step14-trial-replay.cjs');
    const rows=matrix(trial);
    const wins=(level,style)=>rows.filter(r=>r[style].level===level&&r[style].state==='won');
    const castle=wins(1,'targeted');
    assert.ok(castle.length>=6,`Castle targeted wins: ${castle.length}/27`);
    assert.equal(wins(1,'plain').length,0);
    assert.ok(castle.every(({targeted})=>targeted.bossHp===0 && targeted.hp>0));
    assert.deepEqual([0,2].map(level=>wins(level,'targeted').length),[27,27]);
  });
  test('Castle economy comparison changes only its base grants, supply and purchase limits', () => {
    const {historicalCastleEngine,replay,castlePlan,castleSequence}=require('./step16-castle-coverage.cjs');
    const engines={fixed:historicalCastleEngine(),relaxed:historicalCastleEngine('relaxed')};
    const fixed = engines.fixed.create(1), relaxed = engines.relaxed.create(1);
    assert.deepEqual([...relaxed.queue],[...fixed.queue,2,1,2]);
    assert.deepEqual([relaxed.coins,relaxed.cap,relaxed.free],[18,2,3]);
    assert.deepEqual([fixed.coins,fixed.cap,fixed.free],[12,1,3]);
    relaxed.choose('business');
    assert.equal(relaxed.orders[1].coins,18);
    assert.ok(relaxed.place(open(relaxed)[0],'buy'));
    assert.equal(relaxed.coins,6);
    assert.equal(relaxed.place(open(relaxed)[0],'buy'),false,'higher cap does not bypass the ledger');
    assert.deepEqual([0,2].map(level=>engines.relaxed.create(level).coins),[12,12]);
    for (const [arm,base,caps] of [['fixed',12,[1,2,3]],['relaxed',18,[2,3,4]]]){
      const run=replay([...castleSequence.slice(0,2),'business'],castlePlan,engines[arm]);
      assert.deepEqual([...run.ledger].filter(e=>e.kind==='base').map(e=>e.delta),[base,base,base]);
      assert.deepEqual([...run.ledger].filter(e=>e.kind==='waves').map(e=>e.delta),[4,4]);
      assert.deepEqual(run.phases.map(p=>p.cap),caps);
    }
  });
  test('T2 waits 250 ms, then hits a fixed cone rather than the old single target', () => {
    const run = trial.create(0);
    const cell = run.spec.starters[2];
    const [r,c] = [Math.floor(cell/run.map.width),cell%run.map.width];
    const enemy = (id,dr,dc) => ({id,r:r+dr,c:c+dc,kind:'imp',hp:100,progress:2,speed:0,slow:[]});
    run.choose('business'); run.begin();
    for (const key of run.board.keys()) if (key !== cell) run.board.delete(key);
    const front = enemy(100,0,1), beside = enemy(101,.5,1), behind = enemy(102,0,-1);
    run.enemies.push(front,beside,behind);
    // Synthetic stationary targets retain their supplied world coordinates.
    for (let i=0;i<5;i++) run.tick();
    assert.equal(front.hp,100);
    run.tick();
    assert.deepEqual([front.hp,beside.hp,behind.hp],[96,96,100]);
  });
  test('trial maps feature a crawling cat, hopping scarecrow and shambling zombie', () => {
    for (const [level,kind] of ['cat','scarecrow','zombie'].entries()){
      const run = trial.create(level);
      const resident = run.worldTargets.find(e=>e.kind===kind && e.type==='resident');
      assert.ok(resident,`${kind} should appear on trial ${level+1}`);
      assert.equal(run.worldTargets.filter(e=>e.type==='resident').length,4);
      assert.equal(run.enemies.length,0);
      const before = [resident.r,resident.c];
      run.choose('business'); run.begin();
      for (let i=0;i<20;i++) run.tick();
      assert.notDeepEqual([resident.r,resident.c],before);
    }
  });
  test('opening is an isolated, atomic ledger and the choice locks once', () => {
    const storage = new Proxy({}, { get() { throw Error('classic save read'); }, set() { throw Error('classic save write'); } });
    const run = loadTrial({ localStorage: storage }).create(0);
    assert.equal(run.coins, 24);
    assert.equal(run.board.size, 3);
    assert.equal(run.begin(), false);
    assert.equal(run.place(open(run)[0], 'buy'), false);
    assert.equal(run.choose('business'), true);
    assert.equal(run.choose('ritual'), false);
    assert.equal(run.place(-1, 'buy'), false);
    assert.equal(run.coins, 24);
    assert.equal(run.place(open(run)[0], 'buy'), true);
    assert.equal(run.place(open(run)[0], 'buy'), true);
    const t2 = [...run.board].find(([, p]) => p.tier === 2)[0];
    assert.equal(run.order(1, t2), true);
    assert.equal(run.order(1, t2), false);
    assert.equal(run.place(open(run)[0], 'buy'), false);
    assert.equal(run.coins, 18);
    assert.equal(run.ledger.reduce((sum, e) => sum + e.delta, 0), run.coins);
  });
  test('preparation and pause stop the same clock and prevent paused purchases', () => {
    const run = trial.create(2);
    for (let i = 0; i < 100; i++) run.tick();
    assert.equal(run.time, 0);
    run.choose('ritual');
    run.begin();
    for (let i = 0; i < 50; i++) run.tick();
    const progress = run.enemies[0].progress;
    run.pause();
    for (let i = 0; i < 100; i++) run.tick();
    assert.equal(run.time, 2500);
    assert.equal(run.enemies[0].progress, progress);
    assert.equal(run.place(open(run)[0]), false);
    run.pause();
    run.tick();
    assert.equal(run.time, 2550);
  });
  test('direct orders focus in-range towers without turning scenery into wave or ledger progress', () => {
    const run = trial.create(0);
    const site = run.worldTargets.find(e => e.type === 'site');
    const npc = run.worldTargets.find(e => e.type === 'resident');
    const r = Math.round(site.r), c = Math.round(site.c);
    run.board.clear();
    const tower = id => ({tier:1,id,ready:0});
    const a=tower(-1), b=tower(-2), far=tower(-3);
    run.board.set(r*run.map.width+c-1,a);
    run.board.set((r+1)*run.map.width+c,b);
    run.board.set((r<3?7:0)*run.map.width+c,far);
    run.choose('business'); run.begin(); run.tick();
    assert.equal(site.hp,site.maxHp);
    assert.equal(a.aim,null);
    run.selectTargets([npc.id,site.id]);
    assert.equal(run.targetIds.size,2);
    run.selectTargets([site.id]);
    run.tick();
    assert.equal(run.shots.length,2);
    assert.equal(a.aim,site);
    assert.equal(b.aim,site);
    assert.equal(far.aim,null);
    run.selectTargets([]);
    run.tick();
    assert.notEqual(a.aim,site);
    run.selectTargets([site.id]); site.hp=1;
    for (let i=0;i<6;i++) run.tick();
    assert.equal(site.hp,0);
    assert.equal(run.targetIds.size,0);
    assert.equal(run.kills,0);
    assert.equal(run.cleared,0);
    assert.equal(run.coins,24);
    assert.equal(run.selectTargets([site.id, -100]),false);
  });
  test('deterministic ritual consumes two actual towers and never mints currency', () => {
    const run = trial.create(0);
    run.choose('ritual');
    const a = [...run.board].find(([, p]) => p.tier === 2)[0];
    const b = open(run)[0];
    run.place(b);
    assert.equal(run.craft(a, a), false);
    assert.equal(run.craft(a, b), true);
    assert.equal(run.board.has(a) || run.board.has(b), false);
    assert.equal(run.deliver(), true);
    assert.equal(run.deliver(), false);
    assert.equal(run.energy, 75);
    assert.equal(run.coins, 12);
    assert.equal(run.shock(), false);
  });
  test('a deadline resolves once without sending another stage grant; death takes priority', () => {
    for (const doomed of [false,true]){
      const run=trial.create(2);
      run.choose('business'); run.begin(); run.tick();
      run.time=119950;
      run.cleared=5;
      const e=run.enemies[0];
      if (doomed) {run.hp=1;e.progress=run.map.path.length-1-.01;}
      run.tick(); run.tick();
      assert.equal(run.time,120000);
      assert.equal(run.state,doomed?'lost':'won');
      assert.equal(run.reason,doomed?'health':'cleared');
      assert.deepEqual(Array.from(run.ledger,e=>[e.kind,e.delta]),[['opening',24]]);
    }
  });
  test('all 81 sequences replay on fixed inputs and never cross budget or ledger boundaries', () => {
    const {matrix,replay}=require('./step14-trial-replay.cjs');
    const runs=matrix();
    assert.equal(runs.length,81);
    const allowed=['opening','base','waves','order','buy','raidBounty','residentBounty'];
    for (const entry of runs) for (const r of Object.values(entry)){
      let balance=0;
      for (const e of r.ledger){
        assert.ok(allowed.includes(e.kind));
        balance+=e.delta;
        assert.ok(balance>=0);
      }
      assert.equal(balance,r.coins);
      assert.deepEqual(Array.from(r.ledger.filter(e=>e.kind==='opening'),e=>e.delta),[24]);
      assert.ok(r.ledger.filter(e=>e.kind==='base').every(e=>e.delta===12));
      assert.ok(r.ledger.filter(e=>e.kind==='waves').every(e=>e.delta===4));
      assert.ok(r.ledger.filter(e=>e.kind==='raidBounty').every(e=>[5,8,10,20,200].includes(e.delta)));
      assert.ok(r.ledger.filter(e=>e.kind==='waves').length<=2);
      assert.ok(r.ledger.filter(e=>e.kind==='order').length<=6);
      assert.ok(r.ledger.filter(e=>e.kind==='buy').length<=(r.sequence[2]==='business'?7:6));
      assert.ok(['won','lost'].includes(r.state));
    }
    const old = loadTrial({},'a59dbbe');
    const baseline = matrix(old,undefined,false);
    for (const [level,counts] of [[27,27],[0,2],[27,27]].entries()){
      const rows = baseline.filter(({plain})=>plain.level===level);
      assert.deepEqual(['plain','targeted'].map(key=>rows.filter(r=>r[key].state==='won').length),counts);
    }
    const castle=replay(1,['business','business','business'],'targeted',old);
    assert.equal(castle.bossHp,0);
    assert.deepEqual(castle.phases.map(p=>[p.first,p.last]),[[1,2],[3,5],[6,7]]);
    assert.equal(replay(2,['defense','defense','defense']).time,120000);
  });
}
