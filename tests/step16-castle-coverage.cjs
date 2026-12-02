const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {loadTrial} = require('./step14-trial.test.cjs');

const globals = {};
const trial = loadTrial(globals);
const {HauntedDefense: TD, TrialCombat: combat} = globals;
const tracks = trial.tracks;
const sequences = tracks.flatMap(a=>tracks.flatMap(b=>tracks.map(c=>[a,b,c])));
const layout = TD.maps[trial.stages[1].map];
const seals = trial.stages[1].seals;
const road = Array.from({length:layout.path.length*8-7},(_,i)=>TD.routePoint(layout,i/8));
const family = ['spread','t4','t5','t6'];
const historicalRevision = '28c0a49';

// Shared by the VM and the local browser test. The shipped trial never loads this fixture.
function relaxedCastleSource(source){
  for(const [from,to] of [
    ['queue:supply.slice()', 'queue:level === 1 ? supply.concat([2,1,2]) : supply.slice()'],
    ['s.cap = s.phase ? 2 : 1;', 's.cap = (s.phase ? 2 : 1) + (level === 1 ? 1 : 0);'],
    ["credit('base',12);", "credit('base',level === 1 ? 18 : 12);"]
  ]){
    const at=source.indexOf(from);
    assert.ok(at>=0 && source.lastIndexOf(from)===at,`Review the Castle economy fixture: ${from}`);
    source=source.replace(from,to);
  }
  return source;
}

let relaxed;
function castleEngine(arm){
  assert.ok(['fixed','relaxed'].includes(arm),`Unknown Castle economy arm: ${arm}`);
  return arm==='fixed'?trial:(relaxed??=historicalCastleEngine('relaxed'));
}
function historicalSource(file){
  return execFileSync('git',['show',`${historicalRevision}:${file}`],{cwd:__dirname,encoding:'utf8'});
}
function historicalCastleEngine(arm='fixed'){
  return loadTrial({},historicalRevision,arm==='relaxed'?relaxedCastleSource:undefined);
}

function random(seed){
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}
function plan(seed,style){
  const rng=random(seed);
  return {
    style,seed,aim:rng()<.8,shock:[0,6,12,16,19,21][Math.floor(rng()*6)],
    phases:Array.from({length:3},(_,phase)=>({
      focus:rng(),order:rng(),merge:rng(),ritual:rng(),sell:rng(),buy:rng(),mark:rng(),move:rng(),
      cap:phase===2?{spread:3,t4:4,t5:5,t6:6}[style]:style==='spread'?3:rng()<.28?3:4,
      bias:layout.build.map(()=>(rng()-.5)*(seed===1?0:12))
    }))
  };
}

function coverage(cell,tier,reach,focus){
  const r=TD.row(cell,layout), c=TD.col(cell,layout);
  return road.reduce((total,p,i)=>{
    const d=Math.hypot(p.r-r,p.c-c);
    if(d>reach) return total;
    const portion=i/(road.length-1);
    const lateral=Math.min(Math.abs(p.r-r),Math.abs(p.c-c));
    const straight=tier===4 ? (lateral<.05?1.20:1) : 1;
    const slow=layout.slow.includes(layout.path[Math.floor(i/8)]) ? 1.18 : 1;
    return total+straight*slow*(.9+.10*(1-d/reach))*
      (1+(focus-.5)*(portion-.5)*2+(portion>.875&&tier===1?.15:0));
  },0)/8;
}

function replay(sequence,policy,engine=trial,profile){
  const run=engine.create(1,profile), phases=[], damage=[0,0,0], actions=[];
  const initialSupply=run.queue.length;
  let marked=false, maxTier=2;
  function act(method,...args){
    if(!run[method](...args)) return false;
    actions.push([method,...args]);
    return true;
  }
  for(const track of sequence){
    if(run.state!=='prep') break;
    const p=policy.phases[run.phase], phase=run.phase;
    const scores=layout.build.map((cell,i)=>combat.rules.map((rule,tier)=>rule &&
      coverage(cell,tier,rule.reach+(layout.high.includes(cell)?.5:0),p.focus)+
      (phase===2&&seals.includes(cell)?-3:0)+p.bias[i]));
    const score=(cell,tier)=>scores[layout.build.indexOf(cell)][tier];
    const ordered=(cells,tier)=>cells.sort((a,b)=>score(b,tier)-score(a,tier)||a-b);
    const tierCells=(tier)=>ordered(layout.build.filter(c=>run.available(c)&&run.board.get(c)?.tier===tier),tier);
    const merges=()=>{
      for(let tier=1;tier<p.cap;tier++){
        if(tier===1 && (p.merge<.52 || (p.cap===3 && p.merge<.83)) &&
          !(phase===2 && policy.style==='t6')) continue;
        const cells=tierCells(tier);
        const keep=tier===2 && p.merge<.23 && !(phase===2 && policy.style==='t6') ? 1 :
          tier===3 && phase!==2 && p.merge<.55 ? 1 : 0;
        while(cells.length>=keep+2){
          const b=ordered(cells.slice(),tier+1)[0], a=cells.findLast(cell=>cell!==b);
          // Keep the better plot as the destination of the upgrade.
          assert.ok(act('merge',a,b));
          cells.splice(0,cells.length,...tierCells(tier));
        }
      }
    };
    assert.ok(act('choose',track));
    if(track==='defense' && policy.uiMarks && layout.build.some(run.canMark)){
      const mark=policy.uiMarks[phase];
      assert.ok(act('mark',run.canMark(mark)?mark:layout.build.find(run.canMark)));
    }
    const buy=(method)=>act('place',ordered(layout.build.filter(run.open),run.queue[method==='second'?1:0]||1)[0],method);
    const sell=()=>{
      for(const index of p.order<.5?[0,1]:[1,0]){
        const {tier,done}=run.orders[index];
        const cell=tierCells(tier).at(-1);
        if(!done && cell!==undefined && ((tier===1&&p.sell>.55) || (tier===2&&p.sell>.20) || (tier===3&&p.sell>.80))){
          if(act('order',index,cell)) return true;
        }
      }
      return false;
    };
    if(run.swapBuy() && p.buy<.5) buy('second');
    for(let n=0;n<21 && run.queue.length;n++){
      if((run.free && buy('free')) || buy('buy')) continue;
      if(run.paid<run.cap && run.coins<trial.price && sell()) continue;
      if(n===0 || !layout.build.some(run.open)){
        const before=run.board.size;
        merges();
        if(run.board.size<before) continue;
      }
      break;
    }
    if(phase===0 && track==='business' && !run.orders[1].done && (policy.style==='t6'||p.buy>.57)){
      act('order',1,tierCells(2).at(-1));
    }
    if(phase<2 && p.ritual>(track==='ritual'?.34:.86)){
      const cells=tierCells(2);
      if(policy.style!=='t6' && act('craft',cells.at(-1),cells.at(-2))) assert.ok(act('deliver'));
    }
    if(phase===2 && p.ritual>.89 && (run.energy<100||run.hp<10)){
      const cells=tierCells(2);
      if(policy.style!=='t6' && act('craft',cells.at(-1),cells.at(-2))) assert.ok(act('deliver'));
    }
    merges();
    const movers=[...run.board].sort(([a,x],[b,y])=>y.tier-x.tier||score(a,x.tier)-score(b,y.tier));
    for(const [cell,{tier}] of p.move<.5?movers:movers.reverse()){
      const next=ordered(layout.build.filter(run.open),tier)[0];
      if(next!==undefined && score(next,tier)>score(cell,tier)+.25) assert.ok(act('move',cell,next));
    }
    if(track==='defense' && !policy.uiMarks){
      const candidates=layout.build.filter(run.canMark);
      const value=cell=>{
        const tower=run.board.get(cell), tier=tower?.tier||1;
        if(!tower) return -50+score(cell,tier);
        const reach=run.range(cell);
        return (phase===2?road.slice(-25).filter(q=>Math.hypot(q.r-TD.row(cell,layout),q.c-TD.col(cell,layout))<=reach).length:
          (coverage(cell,tier,reach+(phase===0?.5:.25),p.focus)-coverage(cell,tier,reach,p.focus))*8)+p.mark*tier;
      };
      if(candidates.length) assert.ok(act('mark',candidates.sort((a,b)=>value(b)-value(a))[0]));
    }
    if(phase===2 && policy.finalMove) assert.ok(act('move',...policy.finalMove));
    if(phase===2 && policy.highPlot && run.board.get(1)?.tier===1 && run.open(4)) assert.ok(act('move',1,4));
    const board=[...run.board].map(([c,t])=>[c,t.tier]);
    maxTier=Math.max(maxTier,...board.map(([,tier])=>tier));
    phases.push({board,coins:run.coins,energy:run.energy,paid:run.paid,cap:run.cap,supply:run.queue.length});
    assert.ok(act('begin'));
    while(run.state==='battle'){
      const before=run.bossHp, boss=run.enemies.find(e=>e.kind==='boss');
      run.tick();
      if(before!=null && run.bossHp<before && boss) damage[Math.min(2,Math.floor(Math.max(0,boss.progress)/8))]+=before-run.bossHp;
      const target=run.enemies.find(e=>e.kind==='boss'&&run.combat.enemy(e));
      if(target && !marked && policy.aim && target.progress>=(policy.aimAt||0)){
        marked=run.selectTargets([target.id]);
        if(marked) actions.push(['selectBoss',policy.aimAt||0]);
      }
      if(target && run.energy===100 && target.progress>=policy.shock && act('shock')){
        damage[Math.min(2,Math.floor(target.progress/8))]+=60;
      }
    }
  }
  assert.equal(run.coins,run.ledger.reduce((sum,x)=>sum+x.delta,0));
  const deployments=actions.filter(([method])=>method==='place');
  assert.equal(deployments.length+run.queue.length,initialSupply);
  assert.ok(run.ledger.filter(e=>e.kind==='buy').every(e=>e.delta===-12));
  assert.ok(phases.every(p=>p.paid<=p.cap));
  assert.ok(deployments.filter(([, , method])=>method==='free').length<=9);
  return {level:1,sequence,style:policy.style,seed:policy.seed,state:run.state,cleared:run.cleared,
    boss:run.bossHp,hp:run.hp,time:run.time,damage,maxTier,phases,ledger:run.ledger,actions,
    waves:run.waveResults,waveResults:run.waveResults,bossHp:run.bossHp,reason:run.reason,coins:run.coins,
    leaks:run.leaks,kills:run.kills,combat:run.combat.stats,unresolved:run.unresolved()};
}

function compare(a,b){
  return Number(b.state==='won')-Number(a.state==='won') ||
    b.cleared-a.cleared || (a.boss??801)-(b.boss??801) || b.hp-a.hp || a.time-b.time;
}

const castlePlan={...plan(26,'t4'),uiMarks:[37,37,19],aimAt:.12};
const castleSequence=['business','ritual','defense'];
const castleHighPlotPlan={...castlePlan,highPlot:true};
const castleRelaxedCase=[['defense','business','defense'],{...plan(1,'t4'),uiMarks:castlePlan.uiMarks}];
// Same route-coverage policy for all 27 card sequences in the paid-only workshop.
const workshopCastlePlan=plan(10,'t4');
const workshopCastleSequence=['defense','defense','business'];

function armMatrix(policies,arm){
  const engine=historicalCastleEngine(arm);
  return sequences.map(sequence=>policies.map(policy=>replay(sequence,policy,engine)).sort(compare)[0]).sort(compare);
}

function searchPolicies(seeds,styles){
  return styles.flatMap(style=>Array.from({length:seeds},(_,i)=>plan(i+1,style)));
}

function verifyCastle(){
  const historical=historicalCastleEngine();
  const replayBaseline=(sequence,policy)=>replay(sequence,policy,historical);
  const rows=sequences.map(sequence=>replayBaseline(sequence,castlePlan));
  const wins=rows.filter(row=>row.state==='won').sort(compare);
  assert.equal(wins.length,6);
  assert.ok(wins.every(r=>r.sequence[2]==='defense'&&r.cleared===7&&r.boss===0&&r.hp===8));
  const result=replayBaseline(castleSequence,castlePlan);
  assert.ok(result.phases[2].board.every(([cell,tier])=>tier!==4||[19,24,37].includes(cell)));
  assert.equal(result.phases[2].board.filter(([,tier])=>tier===4).length,3);
  assert.equal(result.time,204750);
  const budget=row=>row.ledger.map(({kind,delta,phase})=>[kind,delta,phase]);
  const checks=[
    ['automatic', {aim:false}],
    ['early', {aimAt:.25}],
    ['late', {aimAt:.50}],
    ['move T4 37 to 31', {finalMove:[37,31]}]
  ].map(([label,variant])=>{
    const r=replayBaseline(castleSequence,{...castlePlan,...variant});
    assert.deepEqual(budget(r),budget(result));
    if(label==='early') assert.equal(r.state,'won');
    else assert.equal(r.state,'lost');
    return {change:label,state:r.state,boss:r.boss,hp:r.hp,damage:r.damage};
  });
  const highPlot=sequences.map(sequence=>replayBaseline(sequence,castleHighPlotPlan));
  const highWins=highPlot.filter(row=>row.state==='won').sort(compare);
  assert.equal(highWins.length,21);
  assert.equal(highWins[0].time,201300);
  for(const [aimAt,expected] of [[.75,'won'],[1,'won'],[1.25,'lost']]){
    const r=replayBaseline(castleSequence,{...castleHighPlotPlan,aimAt});
    assert.deepEqual(budget(r),budget(result));
    assert.equal(r.state,expected);
    checks.push({change:`high plot, aim ${aimAt}`,state:r.state,boss:r.boss,hp:r.hp,damage:r.damage});
  }
  console.log(`Historical 800 HP: baseline placement ${wins.length}/27; high-plot T1 ${highWins.length}/27`);
  console.table(wins.map(({sequence,hp,time,damage})=>({sequence:sequence.join('/'),hp,seconds:time/1000,damage})));
  console.table(checks);
}

if(require.main===module && process.argv.includes('--verify')) verifyCastle();
else if(require.main===module && process.argv.includes('--economy')){
  const seeds=Number(process.argv[3]||16);
  assert.ok(Number.isInteger(seeds) && seeds>0,'Expected a positive seed count');
  const policies=[castleHighPlotPlan,...searchPolicies(seeds,family).map(p=>({...p,uiMarks:castlePlan.uiMarks}))];
  for(const arm of ['fixed','relaxed']){
    const shared=armMatrix([castleHighPlotPlan],arm);
    const rows=armMatrix(policies,arm);
    const {sequence,state,cleared,boss,hp,time,style,seed}=rows[0];
    console.log(JSON.stringify({arm,sharedWins:shared.filter(r=>r.state==='won').length,
      sharedBest:{boss:shared[0].boss,hp:shared[0].hp,time:shared[0].time},
      attempts:sequences.length*policies.length,searchWins:rows.filter(r=>r.state==='won').length,
      best:{sequence,state,cleared,boss,hp,time,style,seed}}));
  }
}
else if(require.main===module){
  const seeds=Number(process.argv[2]||8);
  for (const style of (process.argv[3]?[process.argv[3]]:family)){
    const rows=sequences.map(sequence=>Array.from({length:seeds},(_,i)=>replay(sequence,plan(i+1,style))).sort(compare));
    const best=rows.map(r=>r[0]).sort(compare);
    const builds=rows.flat().filter(r=>r.cleared>=5);
    const tier=style==='spread'?3:Number(style[1]);
    const summarize=({sequence,seed,state,boss,hp,time,damage,phases,maxTier})=>
      ({sequence,seed,state,boss,hp,time,damage,board:phases.at(-1)?.board,maxTier});
    const matching=builds.filter(r=>r.maxTier===tier).sort(compare);
    console.log(JSON.stringify({style,attempts:27*seeds,wins:best.filter(r=>r.state==='won').length,
      best:best.slice(0,6).map(summarize),reachedTier:matching.length,bestAtTier:matching[0]&&summarize(matching[0])}));
  }
}
module.exports={plan,replay,sequences,compare,castlePlan,castleHighPlotPlan,castleSequence,
  castleRelaxedCase,castleEngine,historicalCastleEngine,historicalSource,relaxedCastleSource,
  workshopCastlePlan,workshopCastleSequence};
