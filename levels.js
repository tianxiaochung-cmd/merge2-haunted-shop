// Each level: build moves, or a time limit in seconds. Win by surviving TD.wavesFor(level) waves; a timed level
// needs ceil(waves/3) qualifying waves before time runs out. Limits fit the raised mid/late raider HP (STEP14 §2.3.0).
var LEVELS=[
  {moves:30},
  {moves:30},
  {moves:28},
  {moves:28},
  {moves:27},
  {moves:25},
  {moves:25},
  {moves:25},
  {moves:25},
  {seconds:135},
  {seconds:120},
  {moves:25},
  {seconds:140},
  {moves:25},
  {seconds:160},
  {moves:25},
  {seconds:170},
  {seconds:150},
  {moves:22},
  {seconds:260}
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
function blitzMerge(run,coins,now){
  run.multiplier=(now-run.lastMerge<=COMBO_WINDOW)?run.multiplier+1:1;
  run.lastMerge=now;
  var points=coins*10*run.multiplier;
  run.score+=points;
  return points;
}
