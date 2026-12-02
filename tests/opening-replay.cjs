const {loadTrial}=require('./step14-trial.test.cjs');

// Same 27 deterministic placement seeds in both modes; no order proceeds or buffs.
function placement(seed,plots,path,reach,coverage){
  const score=cell=>coverage(cell,path,reach)+(Math.imul(cell+seed*103,2654435761)>>>0)/2**31;
  return plots.reduce((best,cell)=>best==null||score(cell)>score(best)?cell:best,undefined);
}

function trialOpening(engine=loadTrial()){
  return Array.from({length:27},(_,seed)=>{
    const run=engine.create(0), {map}=run, path=map.path;
    // The production UI mandates a card. Ritual grants no combat bonus without a delivery.
    run.choose('ritual');
    for(let i=0;i<run.cap;i++){
      const reach=run.queue[0]===2?2:1.5;
      const cell=placement(seed,map.build.filter(run.open),path,reach,(cell,road,radius)=>{
        const r=Math.floor(cell/map.width),c=cell%map.width;
        return road.reduce((n,p)=>n+Number(Math.hypot(r-Math.floor(p/map.width),c-p%map.width)<=radius),0);
      });
      if(!run.place(cell,'buy'))throw Error(`Opening purchase ${i+1} failed for seed ${seed}`);
    }
    if(!run.begin())throw Error('Opening could not begin');
    while(run.state==='battle')run.tick();
    return {advanced:run.cleared===1&&run.hp>0,perfect:run.leaks===0,hp:run.hp,kills:run.kills};
  });
}

function summarize(rows){
  return {runs:rows.length,advanced:rows.filter(r=>r.advanced).length,perfect:rows.filter(r=>r.perfect).length,
    hp:[Math.min(...rows.map(r=>r.hp)),Math.max(...rows.map(r=>r.hp))],
    kills:[Math.min(...rows.map(r=>r.kills)),Math.max(...rows.map(r=>r.kills))]};
}

if(require.main===module)console.log('Trial L1 W1:',summarize(trialOpening()));
module.exports={placement,trialOpening,summarize};
