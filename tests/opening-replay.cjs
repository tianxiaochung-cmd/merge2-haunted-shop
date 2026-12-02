// 27 deterministic placement seeds; no order proceeds or buffs.
function placement(seed,plots,path,reach,coverage){
  const score=cell=>coverage(cell,path,reach)+(Math.imul(cell+seed*103,2654435761)>>>0)/2**31;
  return plots.reduce((best,cell)=>best==null||score(cell)>score(best)?cell:best,undefined);
}

function summarize(rows){
  return {runs:rows.length,advanced:rows.filter(r=>r.advanced).length,perfect:rows.filter(r=>r.perfect).length,
    hp:[Math.min(...rows.map(r=>r.hp)),Math.max(...rows.map(r=>r.hp))],
    kills:[Math.min(...rows.map(r=>r.kills)),Math.max(...rows.map(r=>r.kills))]};
}

module.exports={placement,summarize};
