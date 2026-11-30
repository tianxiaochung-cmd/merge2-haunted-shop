// Goals: [earn/serve/make, count, item tier for make].
var LEVELS=[
  {moves:30,goals:[['earn',100]],reward:25},
  {moves:30,goals:[['earn',140]],reward:35},
  {moves:28,goals:[['earn',180]],reward:45},
  {moves:28,goals:[['earn',230]],reward:55},
  {moves:27,goals:[['earn',290]],reward:70},
  {moves:25,goals:[['serve',5]],reward:80},
  {moves:25,goals:[['make',2,3]],reward:90},
  {moves:25,goals:[['serve',6]],reward:100},
  {moves:25,goals:[['make',1,4],['serve',4]],reward:110},
  {seconds:135,goals:[['serve',8]],reward:125},
  {seconds:120,goals:[['earn',500]],reward:140},
  {moves:25,goals:[['make',2,4],['earn',500]],reward:155},
  {seconds:120,goals:[['earn',620]],reward:170},
  {moves:25,goals:[['make',1,5],['earn',690]],reward:185},
  {seconds:120,goals:[['make',1,5],['earn',780]],reward:200},
  {moves:25,goals:[['earn',800],['serve',8]],reward:225},
  {seconds:110,goals:[['make',2,5]],reward:250},
  {seconds:90,goals:[['earn',850],['serve',8]],reward:275},
  {moves:22,goals:[['make',2,5],['earn',860]],reward:300},
  {seconds:90,goals:[['make',2,5],['earn',900],['serve',8]],reward:350}
];

var BLITZ_SECONDS=90, COMBO_WINDOW=3000;
var RUSH_PACES=[
  {speed:1,cadence:1},{speed:1.12,cadence:1.2},{speed:1.22,cadence:1.4},{speed:1.35,cadence:1.7}
];
function finalRush(ms){
  return RUSH_PACES[ms<=0?0:ms<=5000?3:ms<=15000?2:ms<=30000?1:0];
}

function readChallengeProgress(data){
  var progress=data.levels||{},stars={};
  Object.entries(progress.stars||{}).forEach(function([level,rank]){
    if(Number.isInteger(+level)&&+level>=1&&+level<=LEVELS.length&&Number.isInteger(rank)&&rank>=1&&rank<=3)stars[level]=rank;
  });
  return {
    levels:{unlocked:Math.min(LEVELS.length,Math.max(1,Math.floor(progress.unlocked)||1)),stars:stars},
    blitzBest:Number.isFinite(data.blitzBest)?Math.max(0,Math.floor(data.blitzBest)):0
  };
}
var LEVEL_STAR_HP=[[3,5],[4,6],[5,8],[6,9]];
function levelStarRequirements(level){
  return LEVEL_STAR_HP[Math.floor((level-1)/5)];
}
function levelStars(level,hp){
  var [two,three]=levelStarRequirements(level);
  return hp>=three?3:hp>=two?2:hp>0?1:0;
}
function goalProgress(goal,run){
  return goal[0]==='earn'?run.earned:goal[0]==='serve'?run.served:(run.made[goal[2]]||0);
}
function levelComplete(goals,run){
  return goals.every(function(goal){return goalProgress(goal,run)>=goal[1];});
}
function blitzMerge(run,coins,now){
  run.multiplier=(now-run.lastMerge<=COMBO_WINDOW)?run.multiplier+1:1;
  run.lastMerge=now;
  var points=coins*10*run.multiplier;
  run.score+=points;
  return points;
}
