var HauntedDefense = (function(){
  var routes=[
    '00 01 02 03 13 23 22 21 20 30 40 41 42 43 53 54 55',
    '00 01 11 21 20 30 40 50 51 41 31 32 42 52 53 54 55',
    '00 10 20 30 31 32 22 12 02 03 04 14 24 34 44 54 55',
    '00 10 20 30 31 21 22 23 24 14 15 25 35 34 44 43 53 54 55',
    '00 01 11 21 31 41 51 52 42 43 53 54 44 34 24 25 35 45 55',
    '00 01 02 03 13 14 04 05 15 25 24 23 22 32 42 52 53 54 55',
    '00 01 11 21 31 32 33 34 24 25 35 45 44 43 42 41 51 52 53 54 55',
    '00 01 11 21 22 23 24 34 44 43 42 32 31 30 40 50 51 52 53 54 55',
    '00 01 11 10 20 30 31 41 40 50 51 52 53 43 33 23 24 34 35 45 55',
    '00 10 11 12 13 23 33 32 42 43 53 54 44 34 24 14 04 05 15 25 35 45 55',
    '00 10 20 30 40 50 51 41 42 52 53 54 44 34 24 23 13 14 15 25 35 45 55',
    '00 01 11 12 02 03 13 23 33 43 42 52 53 54 44 34 24 14 15 25 35 45 55'
  ];
  function distance(a,b){return Math.abs((a/6|0)-(b/6|0))+Math.abs(a%6-b%6);}
  function routeScore(path){
    var runs=[],direction=0;
    for(var i=1;i<path.length;i++){
      var step=path[i]-path[i-1];
      if(step===direction)runs[runs.length-1]++;
      else{runs.push(1);direction=step;}
    }
    // Reward straight runs of at least four tiles and penalize each turn.
    return runs.reduce(function(score,run){return score+(run>=3?run:0)-1;},1);
  }
  var maps=routes.map(function(route,id){
    var path=route.split(' ').map(function(cell){return Number(cell[0])*6+Number(cell[1]);});
    var pathIndex=new Map(path.map(function(cell,i){return [cell,i];}));
    var build=Array.from({length:36},function(_,i){return i;}).filter(function(i){return !pathIndex.has(i);});
    var high=[build[1+id%3],build[6+id%3],...(id%2?[build[10]]:[])];
    var slow=[path[4+id%3],path[path.length-5],...(id%2?[path[9]]:[])];
    var decor=[...build].reverse().find(function(cell){return !high.includes(cell);});
    var locks=[...build].reverse().filter(function(cell){return !high.includes(cell);}).slice(0,6);
    return {id:id,path:path,pathIndex:pathIndex,build:build,high:high,slow:slow,decor:decor,locks:locks};
  });
  var routeScores=maps.map(function(map){return routeScore(map.path);});
  var weights=[[55,33,12],[40,30,15,10,5],[32,24,16,12,8,5,3],[25,22,16,13,10,7,5,2]];
  function band(level){return Math.floor((level-1)/5);}
  function chooseMap(level,last,random){
    var candidates=maps.slice(band(level)*3,band(level)*3+3).filter(function(map){return map.id!==last;});
    return candidates[Math.floor(random()*candidates.length)];
  }
  function pool(level,map){
    var rates=level?weights[band(level)].slice():[24,22,16,13,10,7,5,3];
    if(rates.length>=5){
      var first=map.id-map.id%3,scores=routeScores.slice(first,first+3),score=routeScores[map.id];
      var ranged=score===Math.max(...scores),splash=score===Math.min(...scores);
      if(ranged!==splash){
        rates[0]-=2;
        rates[ranged?2:1]+=rates.length===8?1:2;
        if(rates.length===8)rates[ranged?5:6]++;
      }
    }
    return rates.map(function(w,i){return {tier:i+1,w:w};});
  }
  var towers=[null,
    {range:1.5,damage:5,rate:1,type:'ember',color:0xffae60},
    {range:2,damage:8,rate:.7,type:'splash',radius:.85,color:0xff8e41},
    {range:3,damage:6,rate:1.5,type:'homing',color:0xc09aff},
    {range:2,damage:4,rate:.8,type:'frost',color:0x9debff},
    {range:2.5,damage:3,rate:.65,type:'poison',color:0xa8f579},
    {range:3.5,damage:15,rate:.5,type:'beam',color:0xffdd8b},
    {range:2,damage:25,rate:.4,type:'blast',radius:1.65,color:0xea9bcb},
    {range:4,damage:40,rate:.8,type:'gold',color:0xffdf66}
  ];
  var enemies={imp:[20,1.1,5,1],heavy:[60,.6,10,1],flying:[30,1.5,8,1],elite:[120,.8,20,2],boss:[800,.5,200,5]};
  function enemy(kind,wave){
    var [hp,speed,coins,damage]=enemies[kind];
    if(kind!=='boss')hp=Math.round(hp*(1+.12*(wave-1)));
    return {kind:kind,hp:hp,maxHp:hp,speed:speed,coins:coins,damage:damage,progress:0,slow:[]};
  }
  function wavePlan(wave){
    var count=Math.min(5,wave+2)+Math.floor((wave-1)/3), kinds=[];
    for(var i=0;i<count;i++){
      kinds.push(wave>=6&&i%4===2?'heavy':wave>=4&&i%3===1?'flying':'imp');
    }
    if(wave%5===0)kinds.unshift('boss');
    else if(wave>=9)kinds.push('elite');
    var size=kinds.length<=4?2:3;
    return Array.from({length:size},function(_,i){
      return kinds.slice(Math.floor(i*kinds.length/size),Math.floor((i+1)*kinds.length/size));
    });
  }
  function wavesFor(level){return 3+Math.floor((level-1)*7/19);}
  function offeringCoins(mergeCoins){return Math.min(25,mergeCoins*2);}
  function attackRange(tier,map,cell){return towers[tier].range+(map.high.includes(cell)?.5:0);}
  function fear(hp,progress,end){
    if(hp<2)return 'trembling';
    if(hp<4||progress>=end-3)return 'scared';
    return hp<7||progress>=end/2?'nervous':'calm';
  }
  function vitals(data){
    return {hp:Number.isInteger(data.heroHp)?Math.min(10,Math.max(0,data.heroHp)):10,
      energy:[0,25,50,75,100].includes(data.heroEnergy)?data.heroEnergy:0};
  }
  function nearest(cells,origin){
    return cells.reduce(function(best,cell){return best===undefined||distance(cell,origin)<distance(best,origin)?cell:best;},undefined);
  }
  function blockedPlots(map,locks,blocked,released,count,random){
    var eligible=map.build.filter(function(cell){return !map.high.includes(cell);});
    var open=eligible.filter(function(cell){return !blocked.has(cell)&&(!locks.has(cell)||released.has(cell));});
    var closed=eligible.filter(function(cell){return blocked.has(cell)||locks.has(cell)&&!released.has(cell);});
    var usable=map.build.filter(function(cell){return !blocked.has(cell)&&(!locks.has(cell)||released.has(cell));}).length;
    function sample(cells,amount){
      var result=[];
      while(cells.length&&result.length<amount)result.push(cells.splice(Math.floor(random()*cells.length),1)[0]);
      return result;
    }
    var blocks=sample(open,Math.min(count,Math.max(0,usable-10)+closed.length));
    return {blocks:blocks,opens:sample(closed,blocks.length)};
  }
  return {maps:maps,chooseMap:chooseMap,band:band,distance:distance,nearest:nearest,pool:pool,towers:towers,
    enemy:enemy,wavePlan:wavePlan,wavesFor:wavesFor,offeringCoins:offeringCoins,attackRange:attackRange,fear:fear,vitals:vitals,blockedPlots:blockedPlots};
})();
