const {loadTrial}=require('./step14-trial.test.cjs');
const {matrix,replay}=require('./step14-trial-replay.cjs');

const engine=loadTrial();
const variants={
  baseline:matrix(loadTrial({},'a59dbbe'),undefined,false),
  draft:matrix(engine,{hold:2000,pulse:5000,throwHead:false}),
  bat:matrix(engine,{pulse:5000,throwHead:false}),
  lantern:matrix(engine,{hold:2000,throwHead:false}),
  both:matrix(engine,{throwHead:false}),
  revised:matrix(engine)
};
const seq=(...tracks)=>tracks.map(t=>({b:'business',d:'defense',r:'ritual'})[t]);
const checks=[
  [0,seq('d','d','d'),{move:{phase:0,cells:[[15,16]]}}],
  [1,seq('b','b','b'),{move:{phase:0,cells:[[19,24]]}}],
  [1,seq('r','r','r'),{shock:0}],
  [1,seq('r','r','r'),{shock:12}],
  [2,seq('r','r','r'),{shock:0}],
  [2,seq('r','r','r'),{shock:12}],
  [0,seq('b','b','b'),{sell:{phase:0,order:1,cell:25}}],
  ...[0,1,2].map(level=>[level,seq('d','d','b'),{chain:{phase:2,to:6}}])
];
const sensitivity=checks.map(([level,sequence,options])=>({level,sequence,options,
  before:replay(level,sequence),after:replay(level,sequence,'targeted',engine,undefined,options)
}));
const aggregates=[];
for(const [variant,rows] of Object.entries(variants)) for(let level=0;level<3;level++){
  const games=rows.filter(({plain})=>plain.level===level);
  const target=games.map(row=>row.targeted);
  const best=target.slice().sort((a,b)=>b.cleared-a.cleared ||
    (a.bossHp??Infinity)-(b.bossHp??Infinity) || b.hp-a.hp || a.time-b.time)[0];
  const metric=(get)=>target.reduce((s,r)=>s+(get(r)||0),0)/target.length;
  const stats={variant,level:level+1,plain:games.filter(r=>r.plain.state==='won').length,
    targeted:target.filter(r=>r.state==='won').length,best:best.sequence.join('/'),hp:best.hp,
    boss:best.bossHp,cleared:best.cleared,
    wave5:best.waveResults?.find(w=>w.wave===5)?.time,unresolved:best.unresolved,
    blockedMs:metric(r=>r.combat?.blockedMs),
    hits:metric(r=>r.combat?.tiers.reduce((n,t)=>n+t.hits,0)),
    damage:metric(r=>r.combat?.tiers.reduce((n,t)=>n+t.damage,0)),
    leaks:metric(r=>r.leaks),orders:metric(r=>r.ledger.filter(x=>x.kind==='order').length),
    offerings:metric(r=>r.phases.at(-1)?.offerings),
    boosts:target.filter(r=>r.shock).length};
  aggregates.push(stats);
}
if(process.argv.includes('--json')) console.log(JSON.stringify({aggregates,sensitivity,variants},null,2));
else {
  console.table(aggregates);
  console.table(sensitivity.map(({level,sequence,options,before,after})=>({
    trial:level+1,sequence:sequence.join('/'),change:Object.keys(options)[0],
    from:`${before.state} W${before.cleared} HP${before.hp} B${before.bossHp??'-'}`,
    to:`${after.state} W${after.cleared} HP${after.hp} B${after.bossHp??'-'}`,
    stillBalanced:after.coins===after.ledger.reduce((sum,e)=>sum+e.delta,0),
    shockAt:after.shock?.time
  })));
}
