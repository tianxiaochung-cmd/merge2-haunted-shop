const {loadTrial} = require('./step14-trial.test.cjs');
const {replay:castleReplay,workshopCastlePlan} = require('./step16-castle-coverage.cjs');
const trial = loadTrial();
const preferred = [
  [24,16,40,22,5,11,25,15,39,8,47,1,4,9,17,35,36,37,38,45],
  [24,48,4,37,40,60,19,61,23,16,55,1,5,31,57],
  [25,26,22,3,18,28,38,21,31,41,2,4,5,6,7,20]
];
const sequences = trial.tracks.flatMap(a=>trial.tracks.flatMap(b=>trial.tracks.map(c=>[a,b,c])));
function replay(level,sequence,style='targeted',engine=trial,profile,variant={}){
  const run=engine.create(level,profile), phases=[];
  const plots=style === 'targeted' ? (variant.plots || preferred[level]) : run.map.build;
  const pair=()=>{
    for (const b of plots) for (const a of plots.slice().reverse()){
      const p=run.board.get(a),q=run.board.get(b);
      if (p?.tier >= 2 && p.tier === q?.tier && run.craft(a,b)) return true;
    }
    return false;
  };
  let shock;
  for (const track of sequence){
    if (run.state !== 'prep') break;
    run.choose(track);
    if (variant.move && run.phase === variant.move.phase) {
      for (const [from,to] of variant.move.cells) run.move(from,to);
    }
    if (style === 'targeted' && level === 1 && run.phase === 2){
      for (const cell of run.spec.seals){
        // Move before W6 so both towers can keep firing when their old plots are sealed.
        if (run.available(cell)) run.move(cell,plots.find(run.open));
      }
    }
    for (let n=0;n<15 && style !== 'idle';n++){
      const cell=plots.find(run.open);
      if (cell == null) break;
      if (style === 'targeted' && track === 'business' && run.phase === 1 && run.queue[1] === 3 &&
          run.place(cell,'second')) continue;
      if ((run.free && run.place(cell,'free')) || run.place(cell,'buy')) continue;
      if (style === 'targeted' && track === 'business' && run.paid < run.cap){
        const sold=run.orders.some((o,i)=>{
          const site=plots.slice().reverse().find(c=>run.board.get(c)?.tier === o.tier && run.available(c));
          return run.order(i,site);
        });
        if (sold) continue;
      }
      break;
    }
    if (style === 'blind') {
      for (const b of plots) for (const a of plots) run.merge(a,b);
    } else if (style === 'targeted'){
      if (track === 'ritual' && run.phase < 2 && variant.offer!==false && run.energy < 100) {pair();run.deliver();}
      if (track === 'defense' && level === 1){
        if (run.phase === 1 && run.board.has(37)) {
          const safe=[40,60,61,55,57].find(run.open);
          if (safe != null) run.move(37,safe);
        }
        const b=[24,48,4,60].find(c=>run.board.get(c)?.tier===2);
        const a=plots.slice().reverse().find(c=>c!==b && run.board.get(c)?.tier===2);
        if (a != null && b != null) run.merge(a,b);
      }
    }
    if (variant.chain && run.phase >= variant.chain.phase) {
      for (let tier=1;tier<variant.chain.to;tier++){
        const cells=plots.filter(cell=>run.available(cell) && run.board.get(cell)?.tier===tier);
        for(let i=1;i<cells.length;i+=2) run.merge(cells[i],cells[i-1]);
      }
    }
    if (track === 'defense') {
      const marks = style === 'targeted' && run.phase === 2 ?
        [...plots].sort((a,b)=> (b>=mapTail()-run.map.width?1:0)-(a>=mapTail()-run.map.width?1:0)) : plots;
      run.mark(marks.find(run.canMark));
    }
    if (variant.sell && run.phase===variant.sell.phase) run.order(variant.sell.order,variant.sell.cell);
    const phase={track,from:run.time,first:run.cleared+1,coins:run.coins,paid:run.paid,
      orders:run.orders.filter(o=>o.done).length,gift:run.gift||null,energy:run.energy,
      offerings:run.giftsDelivered || 0,recycled:run.recycledPieces || 0,
      board:[...run.board].map(([c,p])=>[c,p.tier])};
    if (!run.begin()) throw Error('phase failed to start');
    while(run.state === 'battle'){
      run.tick();
      if (style === 'targeted' && run.phase === 2 && run.energy===100 &&
          (level === 1 ? run.enemies.some(e=>e.kind==='boss' && e.progress>=(variant.shock ?? 0)) :
            run.enemies.filter(e=>e.progress>=(variant.shock ?? 0)).length>=3)
          && run.shock()) shock={wave:run.wave,time:run.time};
    }
    phases.push({...phase,to:run.time,last:run.cleared,hp:run.hp});
  }
  function mapTail(){return run.map.path.at(-1);}
  const {state,reason,time,hp,leaks,kills,cleared,bossHp,ledger,coins}=run;
  return {level,sequence,style,state,reason,time,hp,leaks,kills,cleared,bossHp,coins,ledger,phases,shock,
    combat:run.combat?.stats,waveResults:run.waveResults,unresolved:run.unresolved?.()};
}
function matrix(engine=trial,profile,workshop=true){
  return preferred.flatMap((_,level)=>sequences.map(sequence=>({
    plain:replay(level,sequence,'plain',engine,profile),
    targeted:workshop && level===1 ? castleReplay(sequence,workshopCastlePlan,engine,profile) :
      replay(level,sequence,'targeted',engine,profile,{offer:!workshop || level!==2})
  })));
}
if (require.main === module){
  const data=matrix();
  if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(data,null,2)+'\n');
  else for (let level=0;level<3;level++){
    const rows=data.filter(r=>r.plain.level===level);
    console.log(`Trial ${level+1}: simple ${rows.filter(r=>r.plain.state==='won').length}/27; targeted ${rows.filter(r=>r.targeted.state==='won').length}/27`);
    for (const {targeted:r} of rows.filter(row=>row.targeted.state==='won').slice(0,3))
      console.log(r.sequence.join('/'),r.hp+' HP',r.time/1000+'s',r.bossHp??'-',`W${r.cleared}`);
    for (const style of ['idle','blind']) {
      const r=replay(level,['defense','defense','defense'],style);
      console.log(style,r.state,r.reason,`W${r.cleared}`,r.hp+' HP');
    }
  }
}
module.exports = {replay,matrix};
