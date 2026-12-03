var HauntedDefense = (function(){
  // Waypoints use row/column, and # reserves space for scenery.
  var layouts=[
    [19,'..#....##/........./........./........./##......#','10 13 33 36 26 28'],
    [20,'......#/......./....#../..#..../......./......./#......','00 40 45 15 16 66'],
    [21,'..#....#/......../......../..#...../......../#......#','01 41 44 14 16 56'],
    [17,'......#/......./......./...#.../......./......./.......','10 15 55 51 31 30 60 63'],
    [18,'#........#/........../...#....../........../#........#','10 13 03 07 37 35 45 48'],
    [16,'#......./......../......../...##.../......../......../#......#','10 14 04 07 47 45 65 62'],
    [16,'#........#/........../....#...../........../#........#','10 17 37 32 42 48'],
    [15,'......../..#...../......../......../......../#......#','00 04 24 21 41 47 37'],
    [14,'......#/......./..#..../......./......./....#../......./#......','00 40 44 14 16 66 63 73'],
    [15,'#......#/......../......../...##.../...##.../......../......../#......#','10 16 66 61 31 32 52 54'],
    [14,'......../......../...#..../......../......../..#...../#......#','00 50 51 11 15 55 57 37'],
    [13,'#.......#/........./........./...###.../...###.../........./#.......#','10 17 57 51 31 32 22 26 36']
  ];
  // Three authored sites per map: salvage, supply, then the unlockable plot.
  var sites=['15 04 30','13 24 02','13 10 32','02 16 24','23 09 19','25 20 34',
    '08 01 23','15 11 26','33 06 22','24 17 44','32 06 36','38 21 05'];
  var supplies=[
    {kind:'graves',tool:'shuffle'},{kind:'crate',tool:'shuffle'},{kind:'altar',tool:'rainbow'}
  ];
  function row(cell,map){return Math.floor(cell/map.width);}
  function col(cell,map){return cell%map.width;}
  function index(r,c,map){return r*map.width+c;}
  function distance(a,b,map){return Math.abs(row(a,map)-row(b,map))+Math.abs(col(a,map)-col(b,map));}
  function routePoint(map,progress){
    var i=Math.max(0,Math.floor(progress)),a=map.path[i],b=map.path[i+1]??a,t=progress-i;
    return {r:row(a,map)+(row(b,map)-row(a,map))*t,c:col(a,map)+(col(b,map)-col(a,map))*t};
  }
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
  var maps=layouts.map(function([count,mask,waypoints],id){
    var rows=mask.split('/').map(function(line){return line.trim();});
    var map={id:id,width:rows[0].length,height:rows.length,leadIn:1.5};
    var path=[],visited=new Set(),r,c;
    function append(){
      var cell=index(r,c,map);
      if(rows[r]?.[c]!=='.'||visited.has(cell))throw Error('Invalid road in map '+id+' at '+r+','+c);
      visited.add(cell);path.push(cell);
    }
    waypoints.split(' ').forEach(function(token,i){
      var toR=Number(token[0]),toC=Number(token[1]);
      if(!i){r=toR;c=toC;append();return;}
      if(r!==toR&&c!==toC)throw Error('Diagonal road in map '+id);
      while(r!==toR||c!==toC){r+=Math.sign(toR-r);c+=Math.sign(toC-c);append();}
    });
    var pathIndex=new Map(path.map(function(cell,i){return [cell,i];}));
    var candidates=[];
    rows.forEach(function(line,r){
      if(line.length!==map.width)throw Error('Ragged mask in map '+id);
      for(var c=0;c<map.width;c++){
        var cell=index(r,c,map);
        if(line[c]!=='.'||visited.has(cell))continue;
        var roadDistance=Math.min(...path.map(function(step){return distance(step,cell,map);}));
        candidates.push({cell:cell,score:roadDistance*10+(r*7+c*3+id)%10});
      }
    });
    if(candidates.length<count)throw Error('Not enough plots in map '+id);
    var build=candidates.sort(function(a,b){return a.score-b.score||a.cell-b.cell;})
      .slice(0,count).map(function(p){return p.cell;}).sort(function(a,b){return a-b;});
    var high=[build[1+id%3],build[6+id%3],...(id%2?[build[10]]:[])];
    var slow=[path[4+id%3],path[path.length-5],...(id%2?[path[9]]:[])];
    var decor=[...build].reverse().find(function(cell){return !high.includes(cell);});
    var locks=[...build].reverse().filter(function(cell){return !high.includes(cell);}).slice(0,Math.min(6,count-10));
    var cells=path.concat(build).sort(function(a,b){return a-b;});
    var rank=Math.floor(id/3),pumpkins=id%2===0,supply=supplies[id%3];
    var structures=sites[id].split(' ').map(function(token,i){
      var cell=index(Number(token[0]),Number(token[1]),map);
      if(i===0)return {cell:cell,kind:pumpkins?'pumpkins':'lamppost',hp:(pumpkins?42:30)+5*rank,
        reward:{type:'coins',value:pumpkins?20:10}};
      if(i===1)return {cell:cell,kind:supply.kind,hp:64+8*rank,reward:{type:'tool',value:supply.tool}};
      return {cell:cell,kind:'cabin',hp:110+20*rank,reward:{type:'plot'}};
    });
    if(id===9)map.bossHp=334;
    return Object.assign(map,{path:path,pathIndex:pathIndex,build:build,buildSet:new Set(build),cells:cells,
      high:high,slow:slow,decor:decor,locks:locks,structures:structures});
  });
  // Classic fields extend the back half of each road. Trial replays keep the original layouts.
  var roadTails=['18 08 07 06','65 64 63 62 61 60','57 47 37 27','64 65 66 56',
    '49 39 29 28','52 51 41 31 32 33 43','49 39 29 19 09','27 17 16 06',
    '72 71 61 60','55 45 35 34','27 26 16 17 07','35 45 44 43'];
  // Keep the original approaches and sites; the second straight returns along the lower shore.
  var shoreTails=[
    [9,'46 56 55 54 53 52 51 50'],[25,'70 71 72 73 74 75 76'],[18,'67 66 65 64 63 62 61 60'],
    [26,'76 75 74 73 72 71 70'],[19,'59 58 57 56 55 54 53 52 51 50'],[22,'61 71 72 73 74 75 76 77'],
    [23,'59 58 57 56 55 54 53 52 51 50'],[17,'56 66 65 64 63 62 61 60'],[27,'70 80 81 82 83 84 85 86'],
    [20,'30 40 50 60 70 80 81 82 83 84 85 86 87'],[21,'67 77 76 75 74 73 72 71 70'],[18,'61 71 72 73 74 75 76 77 78']
  ];
  var extraSites=[['tree',55],['rocks',42],['scarecrow',38],['bush',30],
    ['lamppost',36],['graves',54],['pumpkins',42]];
  var classicMaps=maps.map(function(base){
    var path=base.path.concat(roadTails[base.id].split(' ').map(s=>index(+s[0],+s[1],base)));
    var oldRoad=new Set(path);
    var structures=base.structures.slice(),reserved=new Set(structures.map(s=>s.cell));
    var roadGap=cell=>Math.min(...path.map(step=>distance(cell,step,base)));
    var closeToKeeper=cell=>distance(cell,path.at(-1),base)<2;
    var sites=Array.from({length:base.width*base.height},(_,i)=>i)
      .filter(cell=>!oldRoad.has(cell)&&!base.buildSet.has(cell)&&!reserved.has(cell)).sort((a,b)=>
      closeToKeeper(a)-closeToKeeper(b)||Math.abs(roadGap(a)-1)-Math.abs(roadGap(b)-1)||
      (a*17+base.id*7)%29-(b*17+base.id*7)%29);
    var placements=sites.slice(0,5).concat(base.locks.filter(cell=>!oldRoad.has(cell)&&!reserved.has(cell))).slice(0,5);
    for(var i=0;i<placements.length;i++){
      var cell=placements[i],[kind,hp]=extraSites[(base.id+i)%extraSites.length];
      structures.push({cell:cell,kind:kind,hp:hp+4*Math.floor(base.id/3),reward:{type:'plot'}});
      reserved.add(cell);
    }
    var [join,shore]=shoreTails[base.id],height=base.height+3;
    path=path.slice(0,join).concat(shore.split(' ').map(s=>index(+s[0],+s[1],base)));
    var turn=col(path.at(-1),base), left=turn===0;
    path.push(index(height-2,turn,base));
    for(var i=0;i<base.width;i++)path.push(index(height-1,left?i:base.width-1-i,base));
    var pathIndex=new Map(path.map((cell,i)=>[cell,i]));
    var cells=Array.from({length:base.width*height},(_,i)=>i);
    var build=cells.filter(cell=>!pathIndex.has(cell)),buildSet=new Set(build);
    [2,base.width-3].forEach(function(c,i){
      var cell=index(height-2,c,base),[kind,hp]=extraSites[(base.id+i*2)%extraSites.length];
      structures.push({cell,kind,hp:hp+4*Math.floor(base.id/3),reward:{type:'plot'}});
      reserved.add(cell);
    });
    var expansion=sites.filter(cell=>!reserved.has(cell)&&buildSet.has(cell));
    for(var cell of build)
      if(!reserved.has(cell)&&row(cell,base)>=base.height&&col(cell,base)%3===0)expansion.push(cell);
    return {...base,height,legacyHeight:base.height,path,pathIndex,build,buildSet,cells,structures,
      high:base.high.filter(cell=>buildSet.has(cell)&&!reserved.has(cell)),
      locks:base.locks.filter(cell=>buildSet.has(cell)&&!reserved.has(cell)),
      expansion:expansion.sort((a,b)=>a-b)};
  });
  var routeScores=maps.map(function(map){return routeScore(map.path);});
  var weights=[[55,33,12],[40,30,15,10,5],[32,24,16,12,8,5,3],[25,22,16,13,10,7,5,2]];
  function band(level){return Math.floor((level-1)/5);}
  function chooseMap(level,last,random,variants=maps){
    var candidates=variants.slice(band(level)*3,band(level)*3+3).filter(function(map){return map.id!==last;});
    return candidates[Math.floor(random()*candidates.length)];
  }
  function pool(level,map){
    // Endless (no level): tiers 6–8 come mostly from merging; buying one is rare (2% total, was 15%).
    var rates=level?weights[band(level)].slice():[27,25,20,16,10,1.4,.5,.1];
    if(rates.length>=5){
      var first=map.id-map.id%3,scores=routeScores.slice(first,first+3),score=routeScores[map.id];
      var ranged=score===Math.max(...scores),splash=score===Math.min(...scores);
      if(ranged!==splash){
        rates[0]-=2;
        // Levels nudge a top tier; Endless keeps its tiny tier 6–8 odds and nudges tier 2/3 instead.
        rates[ranged?2:1]+=rates.length===8&&level?1:2;
        if(rates.length===8&&level)rates[ranged?5:6]++;
      }
    }
    return rates.map(function(w,i){return {tier:i+1,w:w};});
  }
  var towers=[null,
    {range:1.5,damage:4.5,rate:1,type:'ember',color:0xffae60},
    {range:2,damage:7,rate:.7,type:'splash',radius:.85,color:0xff8e41},
    {range:3,damage:5.5,rate:1.5,type:'homing',color:0xc09aff},
    {range:2,damage:3.5,rate:.8,type:'frost',color:0x9debff},
    {range:2.5,damage:2.5,rate:.65,type:'poison',color:0xa8f579},
    {range:3.5,damage:14,rate:.5,type:'beam',color:0xffdd8b},
    {range:2,damage:23,rate:.4,type:'blast',radius:1.65,color:0xea9bcb},
    {range:4,damage:36,rate:.8,type:'gold',color:0xffdf66}
  ];
  var enemies={imp:[26,1.1,5,1],heavy:[72,.6,10,1],flying:[36,1.5,8,1],elite:[144,.8,20,2],boss:[800,.5,200,5],
    cat:[23,1.43,6,1],raven:[28,1.58,7,1],skeleton:[33,1.02,6,1],zombie:[68,.63,10,1],
    scarecrow:[45,.82,7,1],specter:[39,1.34,8,1],vampire:[46,1.19,9,1]};
  var residents=[['cat',20,5],['raven',22,6],['skeleton',28,8],['zombie',40,15],
    ['scarecrow',34,11],['specter',25,7],['vampire',36,12]];
  var residentRespawn=45;
  function residentSpec(kind){
    var entry=residents.find(entry=>entry[0]===kind);
    if(entry)return {kind,hp:entry[1],coins:entry[2]};
  }
  function residentPlan(map,preferred=[]){
    var rotated=residents.map((_,i)=>residents[(map.id+i*3)%residents.length][0]);
    return [...new Set([...preferred,...rotated])].slice(0,4).map(residentSpec);
  }
  function residentRebirth(kind,taken,random=Math.random){
    var available=residents.filter(entry=>entry[0]!==kind&&!taken.includes(entry[0]));
    return residentSpec(available.length&&random()<.35?available[Math.floor(random()*available.length)][0]:kind);
  }
  function roadDistance(r,c,from,to){
    var dr=to.r-from.r,dc=to.c-from.c;
    var t=Math.max(0,Math.min(1,((r-from.r)*dr+(c-from.c)*dc)/(dr*dr+dc*dc||1)));
    return Math.hypot(r-from.r-dr*t,c-from.c-dc*t);
  }
  function residentCanStand(map,r,c){
    if(r< -1||r>map.height||c< -1||c>map.width)return false;
    // The compact island bevels its corners; no shortcut over water between shore lanes.
    if(Math.max(-r,r-map.height+1)>.5&&Math.max(-c,c-map.width+1)>.5)return false;
    for(var rowAt=Math.max(0,Math.ceil(r-.60));rowAt<=Math.min(map.height-1,Math.floor(r+.60));rowAt++)
      for(var colAt=Math.max(0,Math.ceil(c-.60));colAt<=Math.min(map.width-1,Math.floor(c+.60));colAt++)
        if(map.pathIndex.has(index(rowAt,colAt,map)))return false;
    var entry=routePoint(map,0),door=routePoint(map,-map.leadIn-1.12);
    return roadDistance(r,c,entry,door)>=.66&&Math.hypot(r-door.r,c-door.c)>=.94&&
      !map.structures.some(site=>Math.hypot(r-row(site.cell,map),c-col(site.cell,map))<.60);
  }
  var residentRouteCache=new WeakMap();
  function residentRoutes(map){
    if(residentRouteCache.has(map))return residentRouteCache.get(map);
    var nodes=new Map(),key=(r,c)=>r+','+c;
    for(var r=-1;r<=map.height;r+=.5)for(var c=-1;c<=map.width;c+=.5)
      if(residentCanStand(map,r,c))nodes.set(key(r,c),{r,c,neighbors:[]});
    for(var node of nodes.values())node.neighbors=[[0,.5],[0,-.5],[.5,0],[-.5,0]]
      .map(([dr,dc])=>nodes.get(key(node.r+dr,node.c+dc)))
      .filter(next=>next&&residentCanStand(map,(node.r+next.r)/2,(node.c+next.c)/2));
    var remaining=new Set(nodes.values()),parts=[];
    while(remaining.size){
      var connected=new Set([remaining.values().next().value]);
      for(var node of connected)for(var next of node.neighbors)connected.add(next);
      for(var node of connected)remaining.delete(node);
      if(connected.size>=8)parts.push([...connected]);
    }
    // A road can physically isolate an interior pocket. Keep it navigable without bridging the road.
    var routes=parts.sort((a,b)=>b.length-a.length).flat();
    residentRouteCache.set(map,routes);
    return routes;
  }
  function residentStarts(nodes,map){
    var result=[];
    var near=(node,i)=>Math.hypot(node.r-(i<2?map.height*.25:map.height*.72),
      node.c-(i%2===0?map.width*.27:map.width*.70));
    for(var i=0;i<4;i++){
      var choices=nodes.filter(node=>result.every(p=>Math.hypot(p.r-node.r,p.c-node.c)>1.2));
      result.push(choices.reduce((a,b)=>near(b,i)<near(a,i)?b:a));
    }
    return result;
  }
  function spawnResident(npc,node){
    Object.assign(npc,{r:node.r,c:node.c,at:node,prev:null,next:null,steps:0,fleeUntil:0});
  }
  function residentReturn(npc,start,nodes,others){
    var open=node=>others.every(other=>other===npc||!other.hp||Math.hypot(other.r-node.r,other.c-node.c)>.9);
    if(open(start))return start;
    return nodes.filter(open).reduce((a,b)=>Math.hypot(b.r-start.r,b.c-start.c)<Math.hypot(a.r-start.r,a.c-start.c)?b:a);
  }
  function walkResident(npc,dt,now){
    if(!npc.next){
      var choices=npc.at.neighbors.filter(n=>n!==npc.prev);
      if(!choices.length)choices=npc.at.neighbors;
      if(now<npc.fleeUntil)npc.next=choices.reduce((a,b)=>
        Math.hypot(b.r-npc.fromR,b.c-npc.fromC)>Math.hypot(a.r-npc.fromR,a.c-npc.fromC)?b:a);
      else{
        var pick=Math.imul(++npc.steps+(npc.slot+1)*4099+(npc.life+1)*257,0x9e3779b9);
        npc.next=choices[((pick^(pick>>>16))>>>0)%choices.length];
      }
    }
    var dr=npc.next.r-npc.r,dc=npc.next.c-npc.c,dist=Math.hypot(dr,dc);
    var step=dt*.67*(now<npc.fleeUntil?2:1);
    if(step>=dist){
      npc.r=npc.next.r;npc.c=npc.next.c;npc.prev=npc.at;npc.at=npc.next;npc.next=null;
    }else{
      npc.r+=dr*step/dist;npc.c+=dc*step/dist;
    }
  }
  function classicRaidSpeed(kind,speed,map,wave){
    if(kind==='boss')return speed;
    var distance=map.path.length-1+map.leadIn;
    var relative=1+Math.max(-.06,Math.min(.06,(speed/1.21-1)*.16));
    return distance/(wave===1?21.5:20)*relative;
  }
  function raidRadius(unit){
    return unit.kind==='boss'?.50:['heavy','elite','zombie','vampire'].includes(unit.kind)?.32:unit.kind==='cat'?.24:.28;
  }
  function raidGap(a,b){return raidRadius(a)+raidRadius(b)+.01;}
  function raidEntryOpen(units,unit,entry){
    return units.every(other=>!other.hp||other.escaped||other.progress-entry>=raidGap(unit,other));
  }
  function raidFollow(map,unit,desired,leader,leaderNext,seconds){
    var start=unit.progress,gap=raidGap(unit,leader);
    var remaining=Math.max(0,leader.progress-start-gap);
    // Match the leader's own step near the following distance; close larger gaps gradually.
    var limit=Math.min(desired,start+Math.max(0,leaderNext-leader.progress)+remaining*seconds*5,leaderNext-gap);
    if(limit<=start)return start;
    return raidClearStep(map,start,limit,leaderNext,gap);
  }
  function raidClearStep(map,start,limit,other,gap){
    var point=routePoint(map,other),mid;
    function clear(progress){
      var p=routePoint(map,progress);
      return (p.r-point.r)**2+(p.c-point.c)**2>=gap*gap-1e-8;
    }
    if(clear(limit))return limit;
    // At a bend, axial spacing can look wide enough while the actual bodies touch.
    var hi=limit,lo=start;
    for(var i=0;i<12;i++){
      mid=(lo+hi)/2;
      if(clear(mid))lo=mid;else hi=mid;
    }
    return lo;
  }
  function raidRetreat(map,unit,desired,follower,followerNext){
    var start=unit.progress,gap=raidGap(unit,follower);
    var limit=Math.max(desired,followerNext+gap);
    return limit<start?raidClearStep(map,start,limit,followerNext,gap):start;
  }
  function raidKnockback(map,units,shift,floor){
    var follower;
    for(var unit of units.slice().sort((a,b)=>a.progress-b.progress||b.id-a.id)){
      var desired=Math.min(unit.progress,Math.max(floor,unit.progress-shift(unit)));
      unit.progress=follower?raidRetreat(map,unit,desired,follower,follower.progress):desired;
      unit.previousProgress=unit.progress;
      Object.assign(unit,routePoint(map,unit.progress));
      follower=unit;
    }
  }
  // Off-road residents yield or detour around each other. Raiders use the road queue instead.
  function actorTraffic(){
    var last=new Map(),preferences=new Map();
    var turns=[0,.52,-.52,1.05,-1.05,1.57,-1.57,2.09,-2.09];
    var options=[[0,0],[0,.28],[0,-.28],[0,.58],[0,-.58],[-.6,0],[.6,0],
      [-.48,.63],[-.48,-.63],[.48,.63],[.48,-.63],[0,.91],[0,-.91],[-1,0],[1,0]];
    function free(body,from,to,others){
      if(body.canStand&&(!body.canStand(to.r,to.c)||!body.canStand((from.r+to.r)/2,(from.c+to.c)/2)))return false;
      for(var other of others){
        if(other===body||!other.from)continue;
        // Closest separation during this step, not just at its endpoints.
        var p=other.from,q=other.to||p,r=from.r-p.r,c=from.c-p.c;
        var dr=to.r-from.r-q.r+p.r,dc=to.c-from.c-q.c+p.c;
        var v=dr*dr+dc*dc,t=v?Math.max(0,Math.min(1,-(r*dr+c*dc)/v)):0;
        if((r+dr*t)**2+(c+dc*t)**2<(body.radius+other.radius-1e-6)**2)return false;
      }
      return true;
    }
    return function(actors,dt){
      var bodies=actors.map(body=>({...body,from:last.get(body.id)}));
      var reserved=[],nextPreferences=new Map();
      for(var b of bodies){
        var angle=b.heading,dr=Math.cos(angle),dc=Math.sin(angle);
        var prior=preferences.get(b.id),ordered=prior?[prior,...options.filter(option=>option!==prior)]:options;
        // Keep a detour while it is needed, then return to the intended path once clear.
        if(prior&&b.from&&free(b,b.from,b,bodies)&&free(b,b,b,reserved))ordered=options;
        for(var option of ordered){
          var [ahead,side]=option;
          var goal={r:b.r+ahead*dr-side*dc,c:b.c+ahead*dc+side*dr};
          if(!b.from&&!free(b,goal,goal,bodies))continue;
          if(free(b,goal,goal,reserved)){
            b.goal=goal;reserved.push({radius:b.radius,from:goal});
            if(ahead||side)nextPreferences.set(b.id,option);
            break;
          }
        }
      }
      preferences=nextPreferences;
      var result=new Map(),budget=Math.max(0,Math.min(.18,dt))*3.8;
      for(var b of bodies){
        var from=b.from,goal=b.goal;
        if(!from){
          if(!goal||!free(b,goal,goal,bodies))continue;
          b.from=b.to=goal;
        }else{
          b.to=from;
          if(goal&&budget&&(goal.r!==from.r||goal.c!==from.c)){
            var distance=Math.hypot(goal.r-from.r,goal.c-from.c);
            var step=Math.min(budget,distance),heading=Math.atan2(goal.c-from.c,goal.r-from.r);
            var best=Infinity;
            for(var turn of turns){
              var next={r:from.r+step*Math.cos(heading+turn),c:from.c+step*Math.sin(heading+turn)};
              if(!free(b,from,next,bodies))continue;
              var score=Math.hypot(goal.r-next.r,goal.c-next.c);
              if(score<best){best=score;b.to=next;}
              if(!turn)break;
            }
          }
        }
        result.set(b.id,b.to);
      }
      return last=result;
    };
  }
  var rankHealth=[0,5,12,22];
  function enemy(kind,wave,rank=1,map){
    var [hp,speed,coins,damage]=enemies[kind];
    if(kind==='boss')hp=map?.bossHp??hp;
    else{
      hp=Math.round(hp*(1+.12*(wave-1))*(1.20+.08*(rank-1)))+rankHealth[rank-1];
      speed*=1.10+.04*(rank-1);
      coins=Math.floor(coins*.8);
    }
    return {kind:kind,hp:hp,maxHp:hp,speed:speed,coins:coins,damage:damage,progress:0,slow:[]};
  }
  function wavePlan(wave,rank=1){
    var count=Math.min(7,wave+4)+Math.floor((wave-1)/3)+rank-1,kinds=[];
    for(var i=0;i<count;i++){
      kinds.push(wave>=3&&i%5===3?'heavy':wave>=2&&i%4===1?'flying':'imp');
    }
    if(wave>=2){kinds[2]='cat';kinds[5]='raven';}
    if(wave>=3){kinds[4]='skeleton';kinds[6]='zombie';}
    if(wave>=4){
      var cast=['scarecrow','specter','vampire'],offset=(wave+rank)%cast.length;
      kinds[2]=cast[offset];kinds[4]=cast[(offset+1)%3];
    }
    if(wave%5===0)kinds.unshift('boss');
    else if(wave>=9)kinds.push('elite');
    var size=kinds.length<=5?2:3;
    return Array.from({length:size},function(_,i){
      return kinds.slice(Math.floor(i*kinds.length/size),Math.floor((i+1)*kinds.length/size));
    });
  }
  function waveSettlement(defeated,total,earned,early){
    var qualified=defeated>=Math.ceil(total/2),base=5*defeated+(qualified?22:0);
    return {qualified:qualified,reward:base+(early?Math.floor((base+earned)/10):0)};
  }
  function wavesFor(level){return 3+Math.floor((level-1)*7/19);}
  var offerings=[[14,1,20],[28,1,25],[52,2,30],[90,2,35],[125,3,40],[150,3,45],[180,4,50]];
  function offeringRecipe(tier){
    if(!Number.isInteger(tier)||tier<2||tier>8)return null;
    var [coins,hp,energy]=offerings[tier-2];
    return {chance:tier<4?.95:tier<6?.90:.85,hp:hp,coins:coins,energy:energy};
  }
  function craftOffering(recipe,random){return random()<recipe.chance;}
  function attackRange(tier,map,cell){return towers[tier].range+(map.high.includes(cell)?.5:0);}
  function inRange(x,z,target,range){return (target.x-x)**2+(target.z-z)**2<=range**2;}
  function towerTarget(enemies,manual,x,z,range){
    if(manual?.hp>0&&inRange(x,z,manual,range))return manual;
    var target=null;
    for(var enemy of enemies){
      if(enemy.hp>0&&(!target||enemy.progress>target.progress)&&inRange(x,z,enemy,range))target=enemy;
    }
    return target;
  }
  function fear(hp,progress,end){
    if(hp<2)return 'trembling';
    if(hp<4||progress>=end-3)return 'scared';
    return hp<7||progress>=end/2?'nervous':'calm';
  }
  function vitals(data){
    return {hp:Number.isInteger(data.heroHp)?Math.min(10,Math.max(0,data.heroHp)):10,
      energy:Number.isInteger(data.heroEnergy)&&data.heroEnergy>=0&&data.heroEnergy<=100&&data.heroEnergy%5===0?data.heroEnergy:0};
  }
  function nearest(cells,origin,map){
    return cells.reduce(function(best,cell){
      if(best===undefined)return cell;
      var d=distance(cell,origin,map),minimum=distance(best,origin,map);
      return d<minimum||(d===minimum&&cell<best)?cell:best;
    },undefined);
  }
  function layoutPieces(pieces,from,to,available){
    var open=new Set(available),placed=[],deferred=[],overflow=[];
    function place(cell,piece){
      open.delete(cell);placed.push({...piece,r:row(cell,to),c:col(cell,to)});
    }
    pieces.forEach(function(piece){
      var r=Math.round(piece.r*(to.height-1)/(from.height-1));
      var c=Math.round(piece.c*(to.width-1)/(from.width-1));
      var cell=index(r,c,to);
      if(open.has(cell))place(cell,piece);
      else deferred.push([cell,piece]);
    });
    deferred.forEach(function([cell,piece]){
      var next=nearest(Array.from(open),cell,to);
      if(next===undefined)overflow.push(piece);
      else place(next,piece);
    });
    return {placed:placed,overflow:overflow};
  }
  function speedCap(stars){
    var cleared=0,perfect=true;
    for(var i=1;i<=20;i++){
      if(stars[i]>=1&&stars[i]<=3)cleared++;
      if(i<=5&&stars[i]!==3)perfect=false;
    }
    return cleared>=10||perfect?3:cleared>=5?2:1;
  }
  function funding(data){
    var paid=Number.isSafeInteger(data?.paid)&&data.paid>0?data.paid:0;
    var local=Number.isSafeInteger(data?.local)?Math.max(0,Math.min(paid,data.local)):0;
    return {paid:paid,local:local};
  }
  function recycleValue(tier,data){
    var {paid,local}=funding(data);
    var amount=tier>0?Math.floor(Math.min(10*2**(tier-1),paid)/2):0;
    var shared=paid?Math.floor(amount*((paid-local)/paid)):0;
    return {coins:shared,salvage:amount-shared};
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
  return {maps:maps,classicMaps:classicMaps,chooseMap:chooseMap,band:band,row:row,col:col,index:index,distance:distance,nearest:nearest,
    routePoint:routePoint,speedCap:speedCap,funding:funding,recycleValue:recycleValue,
    layoutPieces:layoutPieces,pool:pool,towers:towers,
    enemy:enemy,wavePlan:wavePlan,classicRaidSpeed:classicRaidSpeed,raidRadius:raidRadius,raidEntryOpen:raidEntryOpen,
    raidFollow:raidFollow,raidRetreat:raidRetreat,raidKnockback:raidKnockback,residentPlan:residentPlan,residentRespawn:residentRespawn,
    residentSpec:residentSpec,residentRebirth:residentRebirth,residentRoutes:residentRoutes,residentCanStand:residentCanStand,
    residentStarts:residentStarts,spawnResident:spawnResident,residentReturn:residentReturn,walkResident:walkResident,actorTraffic:actorTraffic,
    waveSettlement:waveSettlement,wavesFor:wavesFor,offeringRecipe:offeringRecipe,craftOffering:craftOffering,
    attackRange:attackRange,inRange:inRange,towerTarget:towerTarget,fear:fear,vitals:vitals,blockedPlots:blockedPlots};
})();
