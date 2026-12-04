/**
 * Merge-2 Haunted Shop  –  game.js
 * Step 6: orbit camera, compact layout, VIP ghosts, Daily Decree, Night Raids
 * Three.js r148 UMD global (vendor/three.min.js)
 */

// ═══════════════════════════════════════════════════════════
//  DATA
// ═══════════════════════════════════════════════════════════
var ITEMS = [
  { tier:1, mergeCoins:10,  orderReward:15   },
  { tier:2, mergeCoins:20,  orderReward:30   },
  { tier:3, mergeCoins:40,  orderReward:60   },
  { tier:4, mergeCoins:80,  orderReward:120  },
  { tier:5, mergeCoins:160, orderReward:240  },
  { tier:6, mergeCoins:320, orderReward:480  },
  { tier:7, mergeCoins:640, orderReward:960  },
  { tier:8, mergeCoins:0,   orderReward:1500 },
];

// No per-wave purchase cap: any workshop coins (including same-wave bounties) can be spent.
var WORKSHOP_OPENING=48,WORKSHOP_GRANT=12,WORKSHOP_PRICE=12;
var RESIDENT_SCALE=.96,RECYCLE_CONFIRM_TIER=5;
// Tower damage multipliers vs raiders, by tier. Fitted on measured wave damage (maps 0–2, wave 3) so one
// T(n+1) deals about 1.1x what two T(n) deal; merging two pieces is then an upgrade, not a downgrade.
var TOWER_POWER=[0,1,3.9,3.3,3.8,7.3,2.8,13,22];
// Pumpkin Shock charge from combat: each player kill +10 (elite +20), at most +40 per wave, so kills alone
// refill it about every 2.5 waves. Offerings still charge on top. Values stay multiples of 5 (save format).
var KILL_ENERGY={elite:10},KILL_ENERGY_BASE=5,WAVE_ENERGY_CAP=30;
// Raider HP (boss included) in Levels mode, by level: 1–5 unchanged, then rising so stronger merged towers and
// combat-charged shocks no longer make mid/late levels a free three-star. Fitted on real-tap replays (STEP14 §2.3.0).
var LEVEL_HP_SCALE=[1,1,1,1,1,1.55,2.1,2.65,3.2,3.75,4.3,4.85,6,6,8.3,8.5,9.8,10.6,9,10];
// Per-map correction in Levels mode, fitted on forced-map replays: map 8 loses about twice as often as maps 6/7,
// map 11 needs no correction once kill charge is +5/+10 (×1.1 left L19 merge play 0/5 on it).
var LEVEL_MAP_HP={8:0.9};
function levelHpScale(level,map){
  return LEVEL_HP_SCALE[Math.min(LEVEL_HP_SCALE.length,Math.max(1,level))-1]*(level>5?LEVEL_MAP_HP[map?.id]||1:1);
}
var RAID_BOUNTY={imp:5,flying:8,heavy:10,elite:20,boss:200};
var GHOST_NAMES  = ['Boo','Casper Jr.','Mimi','Wisp','Spooky','Luna','Pip','Nox'];
var ORDER_WEIGHTS= [{tier:1,w:40},{tier:2,w:30},{tier:3,w:20},{tier:4,w:10}];
var VIP_WEIGHTS  = [{tier:3,w:40},{tier:4,w:35},{tier:5,w:25}];
var NUM_GHOSTS   = 3;
var SAVE_KEY     = 'haunted-shop-save-rebuild-v2';
var LEGACY_SAVE_KEY='haunted-shop-save-v1';
var ASSETS       = 'vendor/assets/';
var reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
var textureLoader;
var particleMaps = {};
var audioClips = {
  click:'ui-sfx/click1.wav', merge:'ui-sfx/switch8.wav', coins:'rpg/handleCoins.ogg',
  serve:'rpg/metalClick.ogg', warning:'rpg/creak2.ogg', hit:'rpg/metalLatch.ogg', tick:'ui-sfx/click2.wav',
  banish:'rpg/metalPot3.ogg', bossDown:'rpg/handleCoins2.ogg'
};
var muted=false, backgroundMusic, raidAudio;
var playingSounds=new Map();
var battleSounds=new Set(['merge','coins','serve','warning','hit','tick','banish','bossDown']);
try{muted=localStorage.getItem('haunted-shop-muted')==='1';}catch(e){}

function playSound(name){
  if(muted||playingSounds.has(name))return;
  var clip=new Audio(ASSETS+'kenney-audio/'+audioClips[name]);
  if(mode&&battleSounds.has(name))clip.playbackRate=battleSpeed;
  clip.volume=name==='click'||name==='tick'?0.25:0.52;
  playingSounds.set(name,clip);
  function remove(){if(playingSounds.get(name)===clip)playingSounds.delete(name);}
  clip.addEventListener('ended',remove,{once:true});
  clip.play().catch(remove);
}

function startMusic(){
  if(muted)return;
  if(!raidAudio&&window.AudioContext)raidAudio=new AudioContext();
  if(raidAudio?.state==='suspended')raidAudio.resume().catch(function(){});
  if(!backgroundMusic){
    backgroundMusic=new Audio();
    backgroundMusic.preload='none';
    backgroundMusic.loop=true;
    backgroundMusic.volume=0.28;
    backgroundMusic.src=ASSETS+'garebear/halloween-pack/audio/music/haunted_hollow_full_song.ogg';
  }
  if(backgroundMusic.paused)backgroundMusic.play().catch(function(){});
}

// One mute state, two controls: the header speaker button and the checkbox in Settings stay in sync.
var muteInput=document.getElementById('audio-muted'),soundToggle=document.getElementById('sound-toggle');
function syncMuteControls(){
  muteInput.checked=muted;
  soundToggle.setAttribute('aria-pressed',muted?'true':'false');
  soundToggle.classList.toggle('sound-muted',muted);
  var icon=soundToggle.querySelector('img');
  icon.dataset.pixelIcon=muted?'sound-off':'sound-on';
  if(window.PixelArt)icon.src=PixelArt.icon(icon.dataset.pixelIcon);
}
function setMuted(next){
  muted=next;
  try{localStorage.setItem('haunted-shop-muted',muted?'1':'0');}catch(e){}
  syncMuteControls();
  if(!muted){startMusic();playSound('click');return;}
  raidSignals.forEach(function(signal){signal.stop();});raidSignals.clear();
  if(backgroundMusic)backgroundMusic.pause();
  playingSounds.forEach(function(clip){clip.pause();});playingSounds.clear();
}
syncMuteControls();
muteInput.addEventListener('change',function(){setMuted(muteInput.checked);});
soundToggle.addEventListener('click',function(){setMuted(!muted);});
document.addEventListener('click',function(e){
  var settings=document.getElementById('game-settings');
  if(settings.open&&!settings.contains(e.target))settings.open=false;
  if(e.target.closest('#mute-control,#sound-toggle,#shake-control,#language-switch'))return;
  startMusic();
  if(e.target.closest('button'))playSound('click');
});

// Daily Decree definitions
var DECREES = [
  { id:'harvest',     icon:'star' },
  { id:'hospitality', icon:'icon_outline_circle' },
  { id:'expansion',   icon:'icon_outline_square' },
  { id:'rush',        icon:'arrow_decorative_e_small' },
];

// ═══════════════════════════════════════════════════════════
//  BOARD CONSTANTS
// ═══════════════════════════════════════════════════════════
var CELL        = 1.0;          // slightly tighter grid
var TILE_SIZE   = CELL - 0.08;
var BOARD_Y     = 0;
var CAM_THETA   = 0.59;

// ═══════════════════════════════════════════════════════════
//  GAME STATE
// ═══════════════════════════════════════════════════════════
var TD=HauntedDefense,battleMap=TD.classicMaps[0],lastLevelMaps=[],hero=TD.vitals({}),defeatedShopkeeper=false;
var actorTraffic=TD.actorTraffic(),trafficAt=0;
var coins           = 0;
var board           = newBoard();
var lockedCells     = new Set();
var structures=[],residents=[],residentNodes=[],structureProgress={},salvage={tools:{}};
var workshop=null;
var trayQueue       = [];
var selected        = null;
var ghosts          = [];
var mergeInProgress = false;
var shelf           = [];
var shelfSize       = 4;
var unlockCost      = 50;
var shelfExpandCost = 100;

// VIP
var ghostSpawnCount = 0;   // total new ghosts spawned this session
var vipActive       = false;

// Decree
var decree          = null;  // null | 'harvest'|'hospitality'|'expansion'|'rush'
var decreeDateKey   = '';    // 'YYYY-MM-DD' of when decree was chosen

// Night Raid
var raidWave=0,raidBosses=0,raidShake=true;
// Highest tier ever reached in Endless; survives Play again, cleared only by Reset progress.
var endlessBest=0,progressReset=false;
var raid=null,raidImps=[],raidNextAt=30,raidWarning=false,battleTime=0,battleWave=0;
var endlessWaveCleared=false;
var raidBannerUntil=0,raidShakeMotion,raidSignals=new Set();
var OFFER_COOLDOWN_MS=20000,offerRemaining=0;
// Offering request (STEP17 §1.5 minimal): a spirit asks for an offering of at least `tier` before its 20 s
// patience runs out. Patience only drains while no raid wave is on (players are busy defending during waves).
// Running out queues penalty raiders onto the next wave; they pay nothing when killed.
var OFFER_PATIENCE_MS=20000,offerRequest=null,offerPenalty=null,offerRequestWave=0;
function offerRequestTier(wave){return wave<=3?2:wave<=6?3:wave<=9?4:5;}
function offerPenaltyKinds(tier){return tier<=2?['imp']:tier<=4?['imp','flying']:['imp','flying','heavy'];}
function offerRequestsOn(){return mode==='levels'||mode==='endless';}
function upcomingWave(){return mode==='endless'?raidWave+1:battleWave+1;}
function tickOfferRequest(ms){
  if(!offerRequestsOn()||raid||defeatedShopkeeper||run?.done||hero.hp<=0)return;
  if(!offerRequest&&!offerPenalty&&offerRequestWave<upcomingWave()){
    var tier=offerRequestTier(upcomingWave());
    offerRequest={tier:tier,left:OFFER_PATIENCE_MS};offerRequestWave=upcomingWave();
    offerRemaining=0;showToast('offerRequestOpen',tier);renderOffering();
    return;
  }
  if(!offerRequest)return;
  offerRequest.left=Math.max(0,offerRequest.left-ms);
  if(offerRequest.left>0)return;
  offerPenalty=offerPenaltyKinds(offerRequest.tier);offerRequest=null;
  showToast('offerRequestLost',offerPenalty.length);playSound('warning');renderOffering();persistRaid();
}
var preparedOffering=0,offeringDraft=null;
var blockedPlots=new Set(),releasedPlots=new Set(),tdMarks={};
var classicCombat,classicEffects,battleEntityId=0;
var mode=null, run=null, endlessSave=null, challengeProgress=readChallengeProgress({});
var shopState=HauntedShop.read({});
var armedTool=null;
var battleSpeed=1,combatNow=0,combatRemainder=0,combatMotions=new Set();
var COMBAT_STEP=TrialCombat.step;

function newBoard(){
  return Array.from({length:battleMap.height},function(){return Array(battleMap.width).fill(null);});
}
function rowOf(cell){return TD.row(cell,battleMap);}
function colOf(cell){return TD.col(cell,battleMap);}
function plotIndex(r,c){return TD.index(r,c,battleMap);}
function boardPieces(){
  var pieces=[];
  board.forEach(function(row,r){row.forEach(function(piece,c){
    if(piece)pieces.push({r:r,c:c,tier:piece.tier,...(piece.paid?{paid:piece.paid,local:piece.local}:{})});
  });});
  return pieces;
}

// ═══════════════════════════════════════════════════════════
//  SAVE / LOAD
// ═══════════════════════════════════════════════════════════
function saveGame(){
  if(mode!=='endless'||mergeInProgress)return;
  endlessSave={
    board:boardPieces(),
    shelf:shelf.map(function(s){return s?s.tier:null;}),
    shelfFunding:shelf.map(function(s){return s?.paid?TD.funding(s):null;}),
    shelfSize:shelfSize, unlockCost:unlockCost, shelfExpandCost:shelfExpandCost,
    lockedCells:Array.from(lockedCells), battlefieldVersion:2,workshop:structuredClone(workshop),trayQueue:trayQueue.slice(),
    heroHp:hero.hp,heroEnergy:hero.energy,battleMapId:battleMap.id,battleEnded:defeatedShopkeeper,canRushWave:endlessWaveCleared,
    preparedOffering:preparedOffering,
    // A wave in progress is replayed on reload, so its penalty raiders are stored as still pending.
    offerRequest:offerRequest&&{...offerRequest},offerPenalty:offerPenalty||raid?.penalty||null,
    offerRequestWave:raid?Math.min(offerRequestWave,raidWave):offerRequestWave,
    structureProgress:structureProgress,salvage:salvage,
    residentCooldowns:Object.fromEntries(residents.map((n,i)=>
      [i,{kind:n.kind,remaining:n.hp?0:Math.max(0,n.respawnAt-battleTime)}])),
    decree:decree, decreeDateKey:decreeDateKey,
  };
  endlessBest=Math.max(endlessBest,bestTierIn(endlessSave));
  persistGame();
}

function bestTierIn(save){
  return Math.max(0,...(save?.board||[]).map(piece=>piece.tier),...(save?.shelf||[]).filter(Number.isInteger));
}
function persistGame(){
  if(progressReset)return;
  try{localStorage.setItem(SAVE_KEY,JSON.stringify(Object.assign({},endlessSave,challengeProgress,shopState,{
    // A raid in progress is not saved, so store the wave as not yet started; leaving mid-wave replays it.
    coins:coins,endlessStarted:!!endlessSave,raidWave:mode==='endless'&&raid?Math.max(0,raidWave-1):raidWave,raidBosses:raidBosses,raidShake:raidShake,endlessBest:endlessBest,levelMapIds:lastLevelMaps,
    offerReadyAt:Date.now()+offerRemaining
  })));}catch(e){}
}
function loadSavedProgress(){
  try{
    var raw=localStorage.getItem(SAVE_KEY),legacy=raw===null?localStorage.getItem(LEGACY_SAVE_KEY):null;
    var data=JSON.parse(raw??legacy)||{};
    if(legacy){
      if(data.endlessStarted!==false&&Array.isArray(data.board)){
        var map=TD.maps[data.battleMapId]||TD.maps[0],old=LEGACY_LAYOUT;
        var locks=map.locks.slice(0,Array.isArray(data.lockedCells)?data.lockedCells.length:6);
        var plan=TD.layoutPieces(data.board.filter(function(piece){return validPiece(piece,old);}),
          old,map,map.build.filter(function(cell){return !locks.includes(cell);}));
        data.board=plan.placed;data.battleMapId=map.id;
        data.lockedCells=locks.map(function(cell){return TD.row(cell,map)+','+TD.col(cell,map);});
      }
      localStorage.setItem(SAVE_KEY,JSON.stringify(data));
    }
    challengeProgress=readChallengeProgress(data);
    if(Number.isFinite(data.coins))coins=data.coins;
    raidWave=Number.isSafeInteger(data.raidWave)&&data.raidWave>0?data.raidWave:0;
    raidBosses=Number.isSafeInteger(data.raidBosses)&&data.raidBosses>=0?data.raidBosses:0;
    raidShake=data.raidShake!==false;
    if(Number.isFinite(data.offerReadyAt))offerRemaining=Math.max(0,Math.min(OFFER_COOLDOWN_MS,data.offerReadyAt-Date.now()));
    lastLevelMaps=Array.isArray(data.levelMapIds)?data.levelMapIds.slice(0,4):[];
    document.getElementById('raid-shake').checked=raidShake;
    if(data.endlessStarted!==false&&Array.isArray(data.board))endlessSave=data;
    // Saves from before endlessBest existed fall back to the strongest piece they still hold.
    endlessBest=Math.max(Number.isSafeInteger(data.endlessBest)?data.endlessBest:0,bestTierIn(endlessSave));
    shopState=HauntedShop.read(data);
  }catch(e){}
}
function validPiece(piece,map){
  return piece&&Number.isInteger(piece.r)&&piece.r>=0&&piece.r<map.height&&
    Number.isInteger(piece.c)&&piece.c>=0&&piece.c<map.width&&
    Number.isInteger(piece.tier)&&piece.tier>=0&&piece.tier<=8;
}
function restoreEndless(data){
  var req=data.offerRequest;
  offerRequest=req&&Number.isInteger(req.tier)&&req.tier>=2&&req.tier<=8&&req.left>0?
    {tier:req.tier,left:Math.min(OFFER_PATIENCE_MS,req.left)}:null;
  offerPenalty=Array.isArray(data.offerPenalty)&&data.offerPenalty.length&&data.offerPenalty.length<=3&&
    data.offerPenalty.every(k=>['imp','flying','heavy'].includes(k))?data.offerPenalty.slice():null;
  offerRequestWave=Number.isInteger(data.offerRequestWave)&&data.offerRequestWave>=0?data.offerRequestWave:0;
  shelfSize=data.shelfSize||4;
  unlockCost=data.unlockCost||50;
  shelfExpandCost=data.shelfExpandCost||100;
  battleMap=TD.classicMaps[data.battleMapId]||TD.classicMaps[0];
  structureProgress=data.structureProgress&&typeof data.structureProgress==='object'?data.structureProgress:{};
  // Older saves also carry a per-wave `purchases` count; it is ignored now that buying is uncapped.
  if(Array.isArray(data.workshop?.entries)&&Number.isSafeInteger(data.workshop.balance)&&data.workshop.balance>=0){
    var {balance,entries,residentBounties}=data.workshop;
    workshop={balance,entries:structuredClone(entries),
      residentBounties:Array.isArray(residentBounties)?residentBounties.slice():[]};
    if(Array.isArray(data.trayQueue))trayQueue=data.trayQueue.filter(t=>Number.isInteger(t)&&t>=1&&t<=8).slice(0,2);
  }
  HauntedShop.catalog.items.forEach(function(item){
    if(item.id==='hammer')return;
    var n=data.salvage?.tools?.[item.id];
    if(Number.isSafeInteger(n)&&n>0)salvage.tools[item.id]=n;
  });
  loadStructures(data.residentCooldowns);
  board=newBoard();
  hero=TD.vitals(data);
  preparedOffering=offeringRecipeFor(data.preparedOffering)?data.preparedOffering:0;
  defeatedShopkeeper=hero.hp===0||data.battleEnded===true;
  endlessWaveCleared=!defeatedShopkeeper&&(data.canRushWave??(raidWave>0));
  if(TD.classicMaps[data.battleMapId]&&Array.isArray(data.lockedCells)){
    var eligible=new Set(buildPlots().map(plotKey));
    lockedCells=new Set(data.lockedCells.filter(key=>eligible.has(key)));
    if(!(data.battlefieldVersion>=2))for(var cell of battleMap.expansion)
      if(!data.battlefieldVersion||rowOf(cell)>=battleMap.legacyHeight)lockedCells.add(plotKey(cell));
  }else{
    var remaining=Array.isArray(data.lockedCells)?Math.min(6,data.lockedCells.length):6;
    setPlotLocks(remaining);
  }
  decree=data.decree||null;
  decreeDateKey=data.decreeDateKey||'';
  var savedShelf=data.shelf||[];
  shelf=Array.from({length:shelfSize},function(_,i){
    return savedShelf[i]?{tier:savedShelf[i],...TD.funding(data.shelfFunding?.[i])}:null;
  });
  putItems(data.board.filter(function(piece){return validPiece(piece,battleMap);}),battleMap);
}

// ═══════════════════════════════════════════════════════════
//  DECREE HELPERS
// ═══════════════════════════════════════════════════════════
function todayKey(){var d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}

function decreeMult(type){
  // Returns the multiplier for a decree effect; default 1 if no decree or wrong type
  if(!decree) return 1;
  if(type==='order'   && decree==='hospitality') return 1.20;
  if(type==='cost'    && decree==='expansion')   return 0.70;
  if(type==='ghostspd'&& decree==='rush')        return 0.80;
  return 1;
}

function orderReward(tier){
  return tier*6 * decreeMult('order');
}
function guestReward(guest,score=false){
  if(score)return Math.floor(ITEMS[guest.tier-1].orderReward*decreeMult('order')*(guest.isVIP?2.5:1));
  return Math.floor(orderReward(guest.tier)*(guest.isVIP?2.5:1));
}

function effectiveCost(base){
  return Math.max(1, Math.floor(base * decreeMult('cost')));
}

function showDecreeModal(onPick){
  // Pick 3 random decrees from 4
  var pool=DECREES.slice(); // copy
  var picks=[];
  while(picks.length<3&&pool.length>0){
    var idx=Math.floor(Math.random()*pool.length);
    picks.push(pool.splice(idx,1)[0]);
  }
  var ov=document.getElementById('decree-overlay');
  var cardsEl=document.getElementById('decree-cards');
  cardsEl.innerHTML='';
  picks.forEach(function(d){
    var btn=document.createElement('button');
    btn.type='button';
    btn.className='decree-card';
    btn.dataset.decree=d.id;
    btn.innerHTML='<span class="decree-label">'+uiIcon(d.icon)+'<span></span></span><span class="decree-desc"></span>';
    btn.addEventListener('click',function(){
      decree=d.id;
      decreeDateKey=todayKey();
      ov.classList.remove('show');
      syncGameDialog();
      updateDecreeBadge();
      renderGhosts();renderShopUI();
      saveGame();
      if(onPick) onPick();
      if(!activeDialog())document.getElementById('btn-reset-view').focus({preventScroll:true});
    });
    cardsEl.appendChild(btn);
  });
  updateDecreeCopy();
  ov.classList.add('show');
  syncGameDialog();
}

function updateDecreeCopy(){
  document.querySelectorAll('.decree-card').forEach(function(btn){
    var copy=text(btn.dataset.decree);
    btn.querySelector('.decree-label span').textContent=copy[0];
    btn.querySelector('.decree-desc').textContent=copy[1];
  });
  updateDecreeBadge();
}
function updateDecreeBadge(){
  var badge=document.getElementById('decree-badge');
  if(!badge) return;
  if(mode==='endless'&&decree){
    var d=DECREES.filter(function(x){return x.id===decree;})[0];
    var copy=d?text(d.id):[];
    badge.innerHTML=d?uiIcon(d.icon)+'<span>'+copy[0]+'</span>':'';
    badge.title=copy[1]||'';
    badge.style.display='inline-flex';
  } else {
    badge.style.display='none';
  }
}

// ═══════════════════════════════════════════════════════════
//  THREE.JS GLOBALS
// ═══════════════════════════════════════════════════════════
var renderer, scene, camera;
var tileMeshes=[],tilesByPlot=new Map(),tileHitGeo,tileHitMat,padGeo,padEdgeGeo,markGeo;
var itemGroup;
var raycaster, ndcPointer;
var itemHitGeometry, itemHitMaterial, hoveredItem;
var animQueue   = [];
var selRing     = null, rangeRing=null,bossAuraGeometry,bossAuraMaterial;
var idleT       = 0;
var ghostT      = 0;
var lastTime    = 0;

// Camera and pointer gesture state
var camTheta    = CAM_THETA;
var camPhi      = 0;      // azimuth
var camRadius   = 8;
var camTargetTheta = camTheta;
var camTargetPhi   = camPhi;
var camTargetRadius= camRadius;
var camX=0,camZ=0,camTargetX=0,camTargetZ=0;
var orbitDragging  = false;
var pointerOrbits=false,pinching=false;
var orbitLastX=0, orbitLastY=0;
var touchPoints=new Map();
var scenery,sceneryId,drawHome;

// ═══════════════════════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════════════════════
function lerp(a,b,t){return a+(b-a)*t;}
function easeOutCubic(t){return 1-(1-t)*(1-t)*(1-t);}
function easeOutBounce(t){
  var n=7.5625,d=2.75;
  if(t<1/d)   return n*t*t;
  if(t<2/d)   return n*(t-=1.5/d)*t+0.75;
  if(t<2.5/d) return n*(t-=2.25/d)*t+0.9375;
  return n*(t-=2.625/d)*t+0.984375;
}
function weightedRandom(weights){
  var total=0,i;for(i=0;i<weights.length;i++)total+=weights[i].w;
  var r=Math.random()*total;
  for(i=0;i<weights.length;i++){r-=weights[i].w;if(r<=0)return weights[i].tier;}
  return weights[0].tier;
}
function itemH(tier){return tier===4?.23:tier===3?.38:tier===2?.55:.64;}
function cellPos(r,c){
  return new THREE.Vector3((c-(battleMap.width-1)/2)*CELL,BOARD_Y,(r-(battleMap.height-1)/2)*CELL);
}
function plotPos(cell){return cellPos(rowOf(cell),colOf(cell));}
function entranceProp(){
  var entry=plotPos(battleMap.path[0]),next=plotPos(battleMap.path[1]);
  return entry.clone().addScaledVector(entry.clone().sub(next),1.12+battleMap.leadIn);
}
function setCameraFromSpherical(){
  var x=camRadius*Math.sin(camTheta)*Math.sin(camPhi);
  var y=camRadius*Math.cos(camTheta);
  var z=camRadius*Math.sin(camTheta)*Math.cos(camPhi);
  camera.position.set(x+camX,y,z+camZ);
  camera.lookAt(camX,0,camZ);
}

// ═══════════════════════════════════════════════════════════
//  TWEEN ENGINE
// ═══════════════════════════════════════════════════════════
function addTween(opts){
  var elapsed=0,duration=opts.duration,ease=opts.ease||'linear';
  animQueue.push({update:function(dt){
    elapsed+=dt;
    var t=Math.min(elapsed/duration,1);
    var et=ease==='bounce'?easeOutBounce(t):ease==='out'?easeOutCubic(t):t;
    opts.update(et);
    if(t>=1){if(opts.onDone)opts.onDone();return true;}
    return false;
  }});
}
function bounceScale(mesh,peak,duration){
  if(reducedMotion.matches)return;
  addTween({duration:duration,update:function(t){
    var lift=Math.sin(Math.PI*t)*(1-t);
    var sx=1+(peak-1)*Math.sin(t*Math.PI*3.5)*(1-t);
    mesh.userData.pop=lift*(peak-1)*1.1;
    mesh.userData.stretch=sx;
  }});
}

// ═══════════════════════════════════════════════════════════
//  LOCAL SPRITES
// ═══════════════════════════════════════════════════════════
var actorFrames={},castFrames={},keeperFrames={},pieceIcons={},cursorIcons={},boardIcons={};
var iconNames={icon_circle:'coin',icon_outline_circle:'ghost-decree',icon_outline_square:'expansion',
  arrow_decorative_e_small:'bolt',star_outline:'star-empty'};
function pieceIcon(tier,skin){
  return pieceIcons[skin||shopState.equipped.pieces]?.[tier||0];
}
function refreshPieceIcons(){
  document.querySelectorAll('img[data-piece-icon]').forEach(function(img){
    img.src=pieceIcon(Number(img.dataset.pieceIcon),img.dataset.pieceSkin);
  });
}

async function initSprites(){
  var actors=castFrames;
  async function decode(src){
    var image=new Image();image.src=src;
    await image.decode();
    return image;
  }
  var keeperImage=await decode(keeperFrames.base);
  for(var fear of ['calm','nervous','scared','trembling'])keeperFrames[fear]=PixelArt.keeper(fear,keeperImage);
  await Promise.all(Object.entries(actors).map(async function(entry){
    actorFrames[entry[0]]=await Promise.all(entry[1].map(decode));
  }));
  await Promise.all(HauntedShop.catalog.cursor.map(async function(item){
    var src=item.id==='ghost'?actorFrames.customer[0].src:
      item.id==='pumpkin'?pieceIcon(2,'classic'):item.id==='bat'?pieceIcon(3,'classic'):PixelArt.icon('hat');
    cursorIcons[item.id]=PixelArt.cursor(item.id,await decode(src));
  }));
  document.querySelectorAll('[data-pixel-icon]').forEach(function(img){
    img.src=PixelArt.icon(img.dataset.pixelIcon);
  });
  document.getElementById('canvas-wrapper').style.setProperty('--woodland-moon','url("'+PixelArt.moonSource()+'")');
  document.querySelector('.hero-body').src=keeperFrames.calm;
}
function actorMarkup(name){
  return '<img class="sprite" src="'+actorFrames[name][0].src+'" alt="">';
}
function setActorFrame(image,name,time,fps){
  var frames=actorFrames[name];
  var index=reducedMotion.matches?0:Math.floor(time*fps)%frames.length;
  if(image.src!==frames[index].src)image.src=frames[index].src;
}
function itemSprite(def){
  return pieceImage(def.tier,'sprite',itemName(def.tier));
}
function pieceImage(tier,classes,alt='',skin){
  var src=pieceIcon(tier,skin);
  return '<img class="'+classes+'" data-piece-icon="'+tier+'"'+(skin?' data-piece-skin="'+skin+'"':'')+
    (src?' src="'+src+'"':'')+' alt="'+alt+'">';
}
function artImage(src,classes){
  return '<img class="'+classes+'" src="'+src+'" alt="">';
}
function uiIcon(name){
  return artImage(PixelArt.icon(iconNames[name]||name),'ui-icon pixel-icon');
}
// ═══════════════════════════════════════════════════════════
//  ITEM MESH
// ═══════════════════════════════════════════════════════════
var pieceMaterials={}, rainbowGeometry, rainbowMaterial;
function pieceMaterial(base,skin=shopState.equipped.pieces){
  if(skin==='classic')return base;
  var key=skin+base.id;
  if(!pieceMaterials[key]){
    var material=base.clone();
    if(skin==='neon'){
      material.color.setHex(0xaedbff);material.emissive.setHex(0x8039ed);material.emissiveIntensity=.28;
      material.roughness=.36;
    }else{
      material.color.setHex(0xffbea6);material.roughness=1;material.flatShading=true;
    }
    pieceMaterials[key]=material;
  }
  return pieceMaterials[key];
}
function rainbowMesh(){
  if(!rainbowGeometry){
    rainbowGeometry=new THREE.OctahedronGeometry(.33,0);
    rainbowGeometry.scale(1,.9,1);rainbowGeometry.translate(0,.30,0);
    var colors=[],color=new THREE.Color();
    for(var face=0;face<8;face++){
      color.setHSL(face/8,.78,.62);
      for(var vertex=0;vertex<3;vertex++)colors.push(color.r,color.g,color.b);
    }
    rainbowGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    var points=rainbowGeometry.attributes.position,uv=[];
    for(var i=0;i<points.count;i++)uv.push(points.getX(i)+points.getZ(i)+.5,points.getY(i));
    rainbowGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    rainbowMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.18,
      map:PixelArt.material('glass'),emissive:0x4f223f,emissiveIntensity:.45});
  }
  return new THREE.Mesh(rainbowGeometry,rainbowMaterial);
}
function makeThumbnails(){
  var originalSize=renderer.getSize(new THREE.Vector2()),ratio=renderer.getPixelRatio();
  var preview=new THREE.Scene(),lens=new THREE.OrthographicCamera(-1,1,1,-1,.1,20);
  preview.add(new THREE.HemisphereLight(0xffe5ce,0x514652,.88));
  var key=new THREE.DirectionalLight(0xffedcd,1.65),rim=new THREE.DirectionalLight(0xa4b9ff,.72);
  key.position.set(5,10,6);rim.position.set(-4,2,-5);preview.add(key,rim);
  var canvas=document.createElement('canvas'),crop=document.createElement('canvas');
  var ctx=canvas.getContext('2d',{willReadFrequently:true});
  function capture(model,eye=[1.25,.85,2.5],margin=.41,size=48,trim=false){
    if(canvas.width!==size){canvas.width=canvas.height=size;renderer.setSize(size,size,false);}
    var parent=model.parent;
    preview.add(model);
    var bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3());
    var half=bounds.getSize(new THREE.Vector3()).length()*margin;
    lens.left=lens.bottom=-half;lens.right=lens.top=half;lens.updateProjectionMatrix();
    lens.position.copy(center).add(new THREE.Vector3(...eye));lens.lookAt(center);
    renderer.render(preview,lens);
    ctx.clearRect(0,0,size,size);ctx.drawImage(renderer.domElement,0,0);
    if(trim){
      var rgba=ctx.getImageData(0,0,size,size).data,x0=size,y0=size,x1=-1,y1=-1;
      for(var y=0;y<size;y++)for(var x=0;x<size;x++)if(rgba[(y*size+x)*4+3]>92){
        x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
      }
      if(x1<0)throw Error('Empty character render');
      var w=x1-x0+1,h=y1-y0+1,scale=(size-6)/Math.max(w,h);
      crop.width=crop.height=size;
      var c=crop.getContext('2d');c.imageSmoothingEnabled=false;
      c.drawImage(canvas,x0,y0,w,h,Math.round((size-w*scale)/2),Math.round((size-h*scale)/2),Math.round(w*scale),Math.round(h*scale));
      ctx.clearRect(0,0,size,size);ctx.drawImage(crop,0,0);
    }
    var image=ctx.getImageData(0,0,size,size),alpha=new Uint8Array(size*size);
    for(var i=0;i<alpha.length;i++)alpha[i]=image.data[i*4+3]>92?255:0;
    for(var i=0;i<alpha.length;i++){
      var k=i*4;
      if(alpha[i])image.data[k+3]=255;
      else if(i%size&&alpha[i-1]||i%size!==size-1&&alpha[i+1]||alpha[i-size]||alpha[i+size]){
        image.data[k]=46;image.data[k+1]=31;image.data[k+2]=48;image.data[k+3]=255;
      }else image.data[k+3]=0;
    }
    ctx.putImageData(image,0,0);
    preview.remove(model);
    if(parent)parent.add(model);
    return canvas.toDataURL();
  }
  // Bake once with the game renderer; no second WebGL context or per-frame icon renders.
  renderer.setPixelRatio(1);renderer.setSize(canvas.width,canvas.height,false);
  try{
    var rainbow=capture(rainbowMesh());
    HauntedShop.catalog.pieces.forEach(function(item){
      var skin=item.id,icons=pieceIcons[skin]=[rainbow];
      for(var tier=1;tier<=8;tier++){
        var model=ShopVisuals.item(tier);
        ShopVisuals.skin(model,function(base){return pieceMaterial(base,skin);});
        icons.push(capture(model));
      }
    });
    HauntedShop.catalog.board.forEach(function(item){
      var base=boardPalettes[item.id]??0x52695a;
      var pad=new THREE.Mesh(padGeo,new THREE.MeshStandardMaterial({color:base,roughness:.93}));
      var edge=new THREE.Mesh(padEdgeGeo,new THREE.MeshStandardMaterial({color:plotEdgeColor(base),roughness:.98}));
      edge.position.y=-.171;pad.add(edge);
      boardIcons[item.id]=capture(pad);
      pad.material.dispose();edge.material.dispose();
    });
    castFrames=ClassicArt.cast(capture);
    var keeper=BattleScenery.character('ghost');
    var apron=new THREE.Mesh(new THREE.BoxGeometry(.245,.185,.055),new THREE.MeshStandardMaterial({
      color:0x318187,map:ClassicArt.surface(4),roughness:1
    }));
    apron.position.set(0,.26,.208);keeper.add(apron);
    var base=capture(keeper,[0,.58,3],.43);
    apron.geometry.dispose();apron.material.dispose();
    keeperFrames.base=base;
  }finally{
    renderer.setPixelRatio(ratio);renderer.setSize(originalSize.x,originalSize.y,false);
  }
}
function createItemMesh(tier){
  var mesh=new THREE.Group(),visual=tier===0?rainbowMesh():ShopVisuals.item(tier);
  if(tier!==0)ShopVisuals.skin(visual,pieceMaterial);
  else visual.castShadow=true;
  var hit=new THREE.Mesh(itemHitGeometry,itemHitMaterial);
  hit.position.y=itemH(tier)/2;hit.scale.y=itemH(tier);
  var heading=new THREE.Group();heading.scale.setScalar(ClassicArt.towerScale);heading.add(visual);
  mesh.add(heading,hit);
  mesh.userData={type:'item',tier:tier,hit:hit,visual:visual,heading:heading,yaw:0,drop:0,pop:0,stretch:1,hover:1};
  return mesh;
}
function plotFloor(cell){return battleMap.high.includes(cell)?-.014:-.046;}
function drawItemGround(mesh,floor){
  var d=mesh.userData,lift=Math.max(0,mesh.position.y-BOARD_Y);
  BattleScenery.seatTower(d.visual,floor+lift);
  BattleScenery.placeShadow(d.shadow,floor-mesh.position.y,.30,lift,mesh.scale.x,mesh.scale.y);
}

function placeItemMesh(r,c,tier,animate,funding){
  if(animate===undefined)animate=true;
  var mesh=createItemMesh(tier);
  var pos=cellPos(r,c);
  mesh.position.copy(pos);
  mesh.userData.r=r;mesh.userData.c=c;
  mesh.userData.shadow=BattleScenery.contactShadow(mesh);
  itemGroup.add(mesh);board[r][c]={tier:tier,mesh:mesh,id:++battleEntityId,ready:0,...TD.funding(funding)};
  if(animate&&!reducedMotion.matches){
    mesh.position.y=mesh.userData.drop=.84;
    addTween({duration:0.37,ease:'bounce',update:function(t){mesh.userData.drop=.84*(1-t);}});
  }
  drawItemGround(mesh,plotFloor(plotIndex(r,c)));
  return mesh;
}
function removeFromScene(mesh){
  if(hoveredItem===mesh)setHover(null);
  itemGroup.remove(mesh);
  classicCombat?.combat.prune();
}

// ═══════════════════════════════════════════════════════════
//  LOCKED TILE VISUALS
// ═══════════════════════════════════════════════════════════
function updateTileLockedVisuals(rebuild){
  if(sceneryId!==battleMap.id){
    if(scenery)BattleScenery.dispose(scenery);
    sceneryId=battleMap.id;
    scenery=BattleScenery.build(battleMap,entranceProp(),plotPos,ClassicArt.lampTexture());
    scene.add(scenery);
    document.getElementById('canvas-wrapper').classList.toggle('pixel-woodland',battleMap.id===0);
    rebuild=true;
  }
  if(rebuild)rebuildTiles();
  tileMeshes.forEach(function(tile){
    var cell=plotIndex(tile.userData.r,tile.userData.c);
    var mark=tile.userData.mark,index=battleMap.pathIndex.get(cell),next=battleMap.path[index+1];
    if(tile.userData.pad){
      var pad=tile.userData.pad,edge=tile.userData.edge;
      pad.material.color.set(plotColor(cell));
      edge.material.color.copy(plotEdgeColor(pad.material.color));
      pad.position.y=plotFloor(cell)-.06;
      mark.position.y=pad.position.y+.07;
    }
    var type=blockedPlots.has(cell)?'crack':index!==undefined?
      (index===0?'entrance':next===undefined?'finish':battleMap.slow.includes(cell)?'slow':null):
      plotLocked(cell)?'lock':battleMap.high.includes(cell)?'high':battleMap.decor===cell?'decor':null;
    mark.visible=!!type;
    if(type){
      mark.material.map=tdMark(type);mark.material.needsUpdate=true;
      var step=next-cell;
      mark.rotation.y=type==='slow'||type==='entrance'?(step===1?-Math.PI/2:step===-1?Math.PI/2:step===battleMap.width?Math.PI:0):0;
    }
  });
  syncLockButtons();
}
function plotEdgeColor(color){return new THREE.Color(0x393a31).lerp(new THREE.Color(color),.35);}
function plotColor(cell){
  if(blockedPlots.has(cell))return 0x312036;
  if(plotLocked(cell))return 0x343032;
  if(battleMap.high.includes(cell))return 0x526a63;
  return boardPalettes[shopState.equipped.board]??scenery.userData.plot;
}
function plotKey(cell){return rowOf(cell)+','+colOf(cell);}
function plotLocked(cell){return lockedCells.has(plotKey(cell))&&!releasedPlots.has(cell);}
function setPlotLocks(remaining=0){
  lockedCells=new Set(battleMap.locks.slice(0,remaining).concat(battleMap.expansion).map(plotKey));
}
function builtPlot(cell){
  var obstacle=structures.find(s=>s.cell===cell);
  return obstacle?!obstacle.hp:battleMap.buildSet.has(cell);
}
function buildPlots(){return battleMap.build.filter(builtPlot);}
function buildable(cell){return builtPlot(cell)&&!blockedPlots.has(cell)&&!plotLocked(cell);}
function freePlots(){return buildPlots().filter(function(cell){return buildable(cell)&&!board[rowOf(cell)][colOf(cell)];});}
function tdMark(type){
  if(tdMarks[type])return tdMarks[type];
  var canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  var ctx=canvas.getContext('2d');
  function line(points,color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
    points.forEach(function([x,y],i){if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.stroke();
  }
  function ring(radius,color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;
    ctx.beginPath();ctx.arc(32,32,radius,0,Math.PI*2);ctx.stroke();
  }
  if(type==='entrance'){
    ring(21,'#351f27aa',6);ring(20,'#ffe5ac',2);
    line([[23,31],[32,23],[41,31]],'#fff0bd',4);
    line([[32,24],[32,41]],'#fff0bd',3);
  }else if(type==='slow'){
    [24,32,40].forEach(function(y){line([[16,y],[26,y+2],[37,y-2],[48,y]],'#a8e6ee',3);});
  }else if(type==='high'){
    line([[20,32],[32,21],[44,32]],'#dcffcf',4);
    line([[23,42],[32,34],[41,42]],'#dcffcf',3);
  }else if(type==='finish'){
    ring(23,'#f9d78d',4);ring(17,'#f9d78dbb',2);
  }else if(type==='crack'){
    line([[16,16],[25,28],[38,23],[29,38],[47,47]],'#eaa2ff',4);
    line([[29,38],[18,46]],'#ab66d8',3);
  }else if(type==='lock'){
    ctx.strokeStyle='#e1b39d';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(32,29,7,Math.PI,Math.PI*2);ctx.stroke();
    ctx.strokeRect(22,29,20,14);
    line([[32,34],[32,37]],'#e1b39d',3);
  }else{
    ctx.fillStyle='#84b9af88';ctx.beginPath();ctx.ellipse(34,34,16,8,-.2,0,Math.PI*2);ctx.fill();
    line([[19,36],[22,26],[26,36],[29,29],[32,36]],'#c2d694',3);
  }
  var texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;
  return tdMarks[type]=texture;
}
var boardPalettes={blood:0x823746,gold:0xa15f2e,green:0x467864};

// ═══════════════════════════════════════════════════════════
//  SELECTION RING
// ═══════════════════════════════════════════════════════════
function showSelRing(r,c){
  clearSelRing();
  var cell=board[r][c];if(!cell)return;
  var pos=cellPos(r,c);
  selRing=new THREE.Mesh(
    new THREE.TorusGeometry(TILE_SIZE*0.52,0.025,8,36),
    new THREE.MeshBasicMaterial({color:0xffd700})
  );
  selRing.rotation.x=Math.PI/2;
  selRing.position.set(pos.x,pos.y+0.025,pos.z);
  scene.add(selRing);
  if(cell.tier){
    var range=classicAttackRange(plotIndex(r,c));
    var shape=TrialCombat.rules[cell.tier];
    rangeRing=new THREE.Mesh(new THREE.RingGeometry(range-.024,range,80),
      new THREE.MeshBasicMaterial({color:0xaee1c6,transparent:true,opacity:.57,depthWrite:false}));
    rangeRing.visible=!shape.angle;
    rangeRing.rotation.x=-Math.PI/2;rangeRing.position.set(pos.x,.019,pos.z);
    scene.add(rangeRing);
  }
}
function clearSelRing(){
  for(var ring of [selRing,rangeRing])if(ring){
    ring.removeFromParent();ring.geometry.dispose();ring.material.dispose();
  }
  selRing=rangeRing=null;
}

// ═══════════════════════════════════════════════════════════
//  PARTICLES
// ═══════════════════════════════════════════════════════════
function spawnParticles(wx,wy,wz,color,count,sprite){
  if(reducedMotion.matches)return;
  color=color||0xffd700; count=count||20;
  var pos=new Float32Array(count*3),vel=[];
  for(var i=0;i<count;i++){
    pos[i*3]=wx;pos[i*3+1]=wy;pos[i*3+2]=wz;
    var a=(i/count)*Math.PI*2+Math.random()*0.4,sp=.8+Math.random()*2.55;
    vel.push({x:Math.cos(a)*sp,y:.9+Math.random()*2.1,z:Math.sin(a)*sp});
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  var mat=new THREE.PointsMaterial({color:color,map:particleMaps[sprite||'spark_04'],
    size:0.33,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  var pts=new THREE.Points(geo,mat);pts.frustumCulled=false;scene.add(pts);
  var el=0;
  animQueue.push({particles:true,update:function(dt){
    el+=dt;var t=el/0.9;
    var pa=geo.attributes.position.array;
    for(var i=0;i<count;i++){pa[i*3]+=vel[i].x*dt;pa[i*3+1]+=(vel[i].y-t*4)*dt;pa[i*3+2]+=vel[i].z*dt;}
    geo.attributes.position.needsUpdate=true;
    mat.opacity=Math.max(0,1-t);
    if(el>=0.9){scene.remove(pts);geo.dispose();mat.dispose();return true;}return false;
  }});
}

function screenPoint(fromWorldPos){
  var fromV=fromWorldPos.clone().project(camera);
  var rect=renderer.domElement.getBoundingClientRect();
  return {x:(fromV.x*.5+.5)*rect.width+rect.left,y:(-fromV.y*.5+.5)*rect.height+rect.top};
}
function centerOf(el){
  var r=el.getBoundingClientRect();
  return {x:r.left+r.width/2,y:r.top+r.height/2};
}
function flyTo(from,to,i,tier){
  var el=document.createElement('img');
  el.className=tier?'item-flight':'coin-fly';
  if(tier)el.dataset.pieceIcon=tier;
  el.src=tier?pieceIcon(tier):PixelArt.icon('coin');el.alt='';
  el.setAttribute('aria-hidden','true');
  el.style.left=from.x+'px';el.style.top=from.y+'px';document.body.appendChild(el);
  var dx=to.x-from.x,dy=to.y-from.y;
  var motion=animateCombatEffect(el,[
    {transform:'translate(-50%,-50%) scale(.72)',opacity:0},
    {transform:'translate(-50%,-50%) translate('+dx*.33+'px,'+(dy*.33-27-i*4)+'px) scale(1.12)',opacity:1,offset:.44},
    {transform:'translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale(.34)',opacity:0}
  ],{duration:tier?365:515,delay:i*39,easing:'cubic-bezier(.23,.62,.3,1)',fill:'both'});
  motion.onfinish=motion.oncancel=function(){el.remove();};
}
function spawnCoinFly(from){
  var el=document.getElementById('coins-display');
  if(reducedMotion.matches){
    el.animate([{borderColor:'#ffcc8e'},{borderColor:''}],{duration:280});
  }else{
    var to=centerOf(el);
    for(var i=0;i<6;i++)flyTo(from,to,i);
  }
}

// ═══════════════════════════════════════════════════════════
//  TRAY
// ═══════════════════════════════════════════════════════════
function ensureTray(){
  var weights=TD.pool(run?.level,battleMap);
  while(trayQueue.length<2)trayQueue.push(weightedRandom(weights));
}
function tierRarity(tier){return ['common','rare','epic','legendary'][Math.floor((tier-1)/2)];}
function tierCorner(def){return '<span class="slot-corner" aria-hidden="true">'+def.tier+'</span>';}
function updateTrayUI(){
  ensureTray();
  var curDef=ITEMS[trayQueue[0]-1],nxtDef=ITEMS[trayQueue[1]-1];
  var ce=document.getElementById('tray-current'),ne=document.getElementById('tray-next');
  ce.innerHTML=itemSprite(curDef)+tierCorner(curDef);ce.className='tray-item current tier-'+curDef.tier;
  ne.innerHTML=itemSprite(nxtDef)+tierCorner(nxtDef);ne.className='tray-item next tier-'+nxtDef.tier;
  ce.dataset.rarity=tierRarity(curDef.tier);ne.dataset.rarity=tierRarity(nxtDef.tier);
  updateWorkshopControls();
}

// ═══════════════════════════════════════════════════════════
//  GHOST CUSTOMERS  (normal + VIP)
// ═══════════════════════════════════════════════════════════
function makeGhost(slot){
  ghostSpawnCount++;
  var isVIP = mode==='endless' && !vipActive && ghostSpawnCount % 5 === 0 && Math.random() < 0.25;
  if(isVIP) vipActive = true;
  var base = {
    slot:slot, state:'active',
    name:GHOST_NAMES[Math.floor(Math.random()*GHOST_NAMES.length)],
    phase:Math.random()*Math.PI*2,
    isVIP:isVIP,
    vipTimer: isVIP ? 45 : 0,
  };
  base.tier = run&&run.level===1&&ghostSpawnCount<=NUM_GHOSTS?slot+1:
    weightedRandom(isVIP?VIP_WEIGHTS:ORDER_WEIGHTS);
  return base;
}

function renderGhosts(slot){
  var container=document.getElementById('ghost-container');
  if(slot===undefined)container.innerHTML='';
  ghosts.forEach(function(g,i){
    if(slot!==undefined&&slot!==i)return;
    var previous=document.getElementById('ghost-'+i);
    var card=document.createElement('button');
    card.type='button';
    var cls='ghost-card'+(g.state==='waiting'?' ghost-waiting':'')+(g.isVIP&&g.state==='active'?' ghost-vip':'');
    card.className=cls; card.id='ghost-'+i;
    if(g.state==='active'){
      if(!g.hasArrived){card.classList.add('ghost-fly-in');g.hasArrived=true;}
      var rew=guestReward(g);
      var countdown=g.isVIP?' <span class="vip-timer" id="vip-timer-'+i+'">'+text('seconds',Math.max(0,Math.ceil(g.vipTimer)))+'</span>':'';
      card.innerHTML=
        '<span class="ghost-icon" id="ghost-icon-'+i+'">'+actorMarkup('customer')+
          (g.isVIP?artImage(PixelArt.icon('crown'),'vip-crown pixel-icon'):'')+'</span>'+
        '<div class="ghost-name"><span class="guest-name"></span>'+countdown+'</div>'+
        '<div class="ghost-order">'+
          '<span class="ghost-want">'+itemSprite(ITEMS[g.tier-1])+'</span>'+
          '<span class="ghost-reward">+'+rew+' '+uiIcon('icon_circle')+'</span>'+
        '</div>';
    } else {
      card.disabled=true;
      card.innerHTML=
        '<span class="ghost-icon" id="ghost-icon-'+i+'">'+actorMarkup('customer')+'</span>'+
        '<div class="ghost-name" data-copy="waiting">'+text('waiting')+'</div>'+
        '<div class="ghost-order">&nbsp;</div>';
    }
    card.addEventListener('click',function(){serveGhost(i);});
    dressGhost(card.querySelector('.ghost-icon'));
    updateGhostCopy(card,g);
    if(previous)previous.replaceWith(card);
    else container.appendChild(card);
  });
}

function updateGhostCopy(card,ghost){
  if(ghost.state!=='active')return;
  var name=ghostName(ghost),reward=guestReward(ghost);
  card.querySelector('.guest-name').textContent=name;
  var label=text('orderSummary',name,ghost.tier,reward);
  card.title=label;card.setAttribute('aria-label',label);
  var timer=card.querySelector('.vip-timer');
  if(timer)card.setAttribute('aria-describedby',timer.id);
  updateVipTimer(timer,ghost.vipTimer);
}
function updateVipTimer(el,timer){
  if(!el)return;
  var label=text('seconds',Math.max(0,Math.ceil(timer)));
  if(el.textContent!==label)el.textContent=label;
}
function replaceGuest(slot,guest){
  guest.returnAt=combatNow+900*decreeMult('ghostspd');
}
function tickGuests(dt){
  ghostT+=dt;
  ghosts.forEach(function(g,i){
    if(g.state==='waiting'){
      if(combatNow>=g.returnAt){ghosts[i]=makeGhost(i);renderGhosts(i);}
      return;
    }
    if(g.isVIP&&g.state==='active'){
      g.vipTimer-=dt;
      if(g.vipTimer<=0){
        // VIP leaves
        vipActive=false;
        g.state='waiting';
        renderGhosts(i);
        showToast('vipLeft');
        replaceGuest(i,g);
      }
    }
  });
}
function drawGuests(){
  ghosts.forEach(function(g,i){
    if(g.state==='waiting')return;
    var icon=document.getElementById('ghost-icon-'+i);
    if(!icon)return;
    setActorFrame(icon.firstElementChild,'customer',ghostT+g.phase,6);
    if(!reducedMotion.matches)icon.style.transform='translateY('+(Math.sin(ghostT*2.5+g.phase)*3.5)+'px)';
    if(g.isVIP)updateVipTimer(document.getElementById('vip-timer-'+i),g.vipTimer);
  });
}

// ═══════════════════════════════════════════════════════════
//  SERVE GHOST
// ═══════════════════════════════════════════════════════════
function serveGhost(slot){
  if(!canPlay())return;
  var ghost=ghosts[slot];
  if(!ghost||ghost.state!=='active')return;
  if(!selected){showToast('pickOrder');return;}
  var r=selected.r,c=selected.c,cell=board[r][c];if(!cell)return;
  if(cell.tier===0){showToast('rainbowOnly');return;}
  if(cell.tier!==ghost.tier){
    showToast('wrongOrder',ghost,ghost.tier,cell.tier);
    clearSelRing();selected=null;return;
  }
  var earned=guestReward(ghost),points=mode==='blitz'?guestReward(ghost,true)*10:0;
  var mesh=cell.mesh,worldPos=mesh.position.clone();
  var ghostEl=document.getElementById('ghost-icon-'+slot);
  clearSelRing();selected=null;board[r][c]=null;
  if(ghost.isVIP) vipActive=false;

  var from=screenPoint(worldPos.clone().add(new THREE.Vector3(0,itemH(cell.tier)*.5,0)));
  removeFromScene(mesh);
  if(ghostEl&&!reducedMotion.matches)flyTo(from,centerOf(ghostEl),0,cell.tier);
  playSound('serve');playSound('coins');
  spawnCoinFly(ghostEl?centerOf(ghostEl):from);
  postWorkshop('workshopOrder',earned);
  if(mode==='blitz')run.score+=points;
  if(ghost.isVIP){
    spawnParticles(worldPos.x,worldPos.y+0.5,worldPos.z,0xffd700,40,'star_04');
    showToast('vipServed',earned);
  } else {
    spawnParticles(worldPos.x,worldPos.y+0.5,worldPos.z,0xffd700);
    showToast('orderServed',ghost.name,ghost.tier,earned);
  }
  ghost.state='waiting';renderGhosts(slot);
  document.getElementById('ghost-'+slot).classList.add('ghost-served');
  replaceGuest(slot,ghost);
  showFloatLabel3D('+'+(points||earned),worldPos);
  saveGame();
  if(run?.level)checkLevel();
}

// ═══════════════════════════════════════════════════════════
//  SHOP SHELF
// ═══════════════════════════════════════════════════════════
function shelveSelected(){
  if(!selected){showToast('pickShelf');return;}
  var r=selected.r,c=selected.c,cell=board[r][c];if(!cell)return;
  if(cell.tier===0){showToast('rainbowOnly');return;}
  var slotIdx=-1;for(var i=0;i<shelfSize;i++)if(!shelf[i]){slotIdx=i;break;}
  if(slotIdx===-1){showToast('shelfFull');return;}
  var mesh=cell.mesh;board[r][c]=null;clearSelRing();selected=null;
  addTween({duration:0.3,ease:'out',
    update:function(t){mesh.scale.setScalar(lerp(1,0,t));mesh.position.y+=0.05;},
    onDone:function(){removeFromScene(mesh);}
  });
  shelf[slotIdx]={tier:cell.tier,...TD.funding(cell)};renderShopUI();saveGame();
  showToast('stocked',cell.tier);
}
function unshelve(slotIdx){
  if(!shelf[slotIdx])return;
  var target=freePlots()[0];
  if(target===undefined){showToast('noRoom');return;}
  var piece=shelf[slotIdx];shelf[slotIdx]=null;
  placeItemMesh(rowOf(target),colOf(target),piece.tier,true,piece);renderShopUI();saveGame();
  showToast('returned',piece.tier);
}
function renderShopUI(){
  var panel=document.getElementById('shop-panel');if(!panel)return;
  var slotsHtml='';
  for(var i=0;i<shelfSize;i++){
    var item=shelf[i];
    if(item){
      var def=ITEMS[item.tier-1];
      slotsHtml+='<button type="button" class="shelf-slot occupied tier-'+def.tier+'" data-rarity="'+tierRarity(def.tier)+'" data-shelf-idx="'+i+'">'+
        itemSprite(def)+tierCorner(def)+'</button>';
    }else{
      slotsHtml+='<div class="shelf-slot empty" data-shelf-idx="'+i+'"><span class="shelf-empty-label">'+text('emptyShelf')+'</span></div>';
    }
  }
  var expandEff=effectiveCost(shelfExpandCost);
  panel.innerHTML=
    '<div class="shop-header"><span class="shop-title">'+text('shopTitle')+'</span></div>'+
    '<div class="shelf-grid">'+slotsHtml+'</div>'+
    '<div class="shop-actions">'+
      '<button class="btn btn-gold btn-sm" id="btn-shelve">'+text('stock')+'</button>'+
      '<button class="btn btn-ghost btn-sm" id="btn-expand-shelf">'+text('expand')+' '+expandEff+uiIcon('icon_circle')+'</button>'+
    '</div>';
  document.querySelectorAll('.shelf-slot.occupied').forEach(function(el){
    el.addEventListener('click',function(){unshelve(Number(el.dataset.shelfIdx));});
  });
  document.getElementById('btn-shelve').addEventListener('click',shelveSelected);
  document.getElementById('btn-expand-shelf').addEventListener('click',expandShelf);
}

// ═══════════════════════════════════════════════════════════
//  COIN SPENDING
// ═══════════════════════════════════════════════════════════
// Default spot for the Buy button: the free plot whose range reaches the most road cells for the queued
// piece; ties go to the plot that first sees the road nearest the spawn. Tapping a plot builds exactly there.
function bestBuildPlot(){
  var plots=freePlots();
  if(!plots.length)return undefined;
  ensureTray();
  var reach=TrialCombat.rules[trayQueue[0]].reach,path=battleMap.path,best,bestScore=-Infinity;
  for(var cell of plots){
    var score=0,last=-1;
    path.forEach(function(step,i){
      if(Math.hypot(rowOf(cell)-rowOf(step),colOf(cell)-colOf(step))<=reach){score++;last=i;}
    });
    score+=last/(path.length+1);
    if(score>bestScore){best=cell;bestScore=score;}
  }
  return best;
}
function buyItem(target=bestBuildPlot()){
  if(!canPlay()||mergeInProgress||armedTool)return;
  if(workshop.balance<WORKSHOP_PRICE){showToast('workshopUnavailable');return;}
  if(run?.level&&run.moves===0){showToast('noBuildMoves');return;}
  if(target===undefined){showToast('noRoom');return;}
  if(!buildable(target)||board[rowOf(target)][colOf(target)])return;
  ensureTray();
  var tier=trayQueue.shift();
  placeItemMesh(rowOf(target),colOf(target),tier,true);
  if(run?.level&&run.moves!==undefined){run.moves--;checkLevel();}
  postWorkshop('workshopPurchase',-WORKSHOP_PRICE);
  updateTrayUI();flashTile(rowOf(target),colOf(target));saveGame();
}
function plotUnlockCost(cell){return effectiveCost(battleMap.expansion.includes(cell)?50:unlockCost);}
function syncLockButtons(){
  for(var [cell,button] of lockButtons){
    if(builtPlot(cell)&&plotLocked(cell)&&!blockedPlots.has(cell))continue;
    if(document.activeElement===button)renderer.domElement.focus({preventScroll:true});
    button.remove();lockButtons.delete(cell);
  }
  for(var cell of buildPlots()){
    if(!plotLocked(cell)||blockedPlots.has(cell)||lockButtons.has(cell))continue;
    const plot=cell,button=document.createElement('button');
    button.type='button';button.className='build-target';button.dataset.lockPlot=plotKey(cell);
    button.addEventListener('click',()=>unlockCell(plot));
    lockButtons.set(cell,button);buildTargets.appendChild(button);
  }
}
function unlockCell(cell){
  if(!canPlay()||mergeInProgress||armedTool||!builtPlot(cell)||blockedPlots.has(cell)||!plotLocked(cell))return;
  var cost=plotUnlockCost(cell);
  if(workshop.balance<cost){showToast('unlockPoor',cost);return;}
  lockedCells.delete(plotKey(cell));
  postWorkshop('workshopPlot',-cost);
  if(!battleMap.expansion.includes(cell))unlockCost*=2;
  updateCoinsUI();updateTileLockedVisuals();renderShopUI();saveGame();
  showToast('unlocked');
}
function expandShelf(){
  if(!canPlay()||mode!=='endless')return;
  if(shelfSize>=12){showToast('shelfMax');return;}
  var cost=effectiveCost(shelfExpandCost);
  if(workshop.balance<cost){showToast('expandPoor',cost);return;}
  postWorkshop('workshopShelf',-cost);shelfExpandCost*=2;shelfSize+=2;shelf.push(null,null);
  updateCoinsUI();renderShopUI();saveGame();
  showToast('expanded',shelfSize);
}

// ═══════════════════════════════════════════════════════════
//  NIGHT RAID
// ═══════════════════════════════════════════════════════════
var raidWrapper=document.getElementById('canvas-wrapper'),raidBanner=document.getElementById('raid-banner');
var buildTargets=document.getElementById('build-targets'),targetAuto=document.getElementById('target-auto');
var lockButtons=new Map();
var selectionInfo=document.getElementById('selection-info'),focusTarget=null,focusRing,targetHitGeometry;
targetAuto.addEventListener('click',function(){
  clearSelection();drawBattle();renderer.domElement.focus({preventScroll:true});
});

function selectedTower(){return selected&&board[selected.r]?.[selected.c];}
function clearSelection(){
  selected=focusTarget=null;
  clearSelRing();
}
function chooseTarget(site){
  if(!canPlay()||armedTool||mergeInProgress||!targetAvailable(site))return;
  var next=focusTarget===site?null:site;
  clearSelection();focusTarget=next;
  drawBattle();
}
function targetAvailable(site){
  return site.hp>0&&!site.trafficWaiting&&(!site.enemy||activeEnemy(site));
}
function loadStructures(cooldowns){
  actorTraffic=TD.actorTraffic();trafficAt=battleTime;
  structures.forEach(function(site){
    if(site.model){site.hit.removeFromParent();BattleScenery.dispose(site.model);}
  });
  residents.forEach(npc=>npc.actor?.removeFromParent());
  clearSelection();
  buildTargets.replaceChildren();
  lockButtons.clear();
  residentNodes=TD.residentRoutes(battleMap);
  var starts=TD.residentStarts(residentNodes,battleMap);
  residents=TD.residentPlan(battleMap).map(function(spec,i){
    var saved=cooldowns?.[i];
    var delay=saved?.remaining??cooldowns?.[spec.kind],start=starts[i];
    spec=TD.residentSpec(saved?.kind)||spec;
    delay=Number.isFinite(delay)?Math.min(TD.residentRespawn,Math.max(0,delay)):0;
    var npc={...spec,id:++battleEntityId,type:'resident',resident:true,maxHp:spec.hp,hp:delay?0:spec.hp,
      slot:i,start:start,respawnAt:battleTime+delay,life:0};
    TD.spawnResident(npc,start);worldPosition(npc);return npc;
  });
  structures=battleMap.structures.map(function(spec){
    var pos=plotPos(spec.cell),saved=structureProgress[battleMap.id]?.[spec.cell];
    return {...spec,id:++battleEntityId,type:'structure',structure:true,x:pos.x,z:pos.z,maxHp:spec.hp,hp:Number.isFinite(saved)?Math.max(0,Math.min(spec.hp,saved)):spec.hp};
  });
}
function mountStructures(){
  var route=[entranceProp(),...battleMap.path.map(plotPos)];
  structures.forEach(function(site){
    if(!site.hp)return;
    var lighting=site.kind==='lamppost'?{yaw:BattleScenery.lampHeading(route,site.x,site.z),texture:ClassicArt.lampTexture()}:null;
    site.model=BattleScenery.destructible(battleMap,site.kind,lighting);
    site.model.position.set(site.x,0,site.z);scene.add(site.model);
    var height=({lamppost:1.10,cabin:1,tree:1.16,scarecrow:.98})[site.kind]||.55;
    mountTargetHit(site,site.model,.78,height,-.20);
    mountTarget(site);
  });
  residents.forEach(function(npc){
    mountActor(npc);
    mountTarget(npc);
  });
}
function mountTargetHit(site,model,width,height,bottom){
  var hit=site.hit=new THREE.Mesh(targetHitGeometry,itemHitMaterial);
  hit.scale.set(width,height,width);
  hit.position.y=bottom+height/2;
  hit.userData.site=site;
  model.add(hit);
}
function mountActor(site){
  var rig=site.rig=ClassicArt.actor(site.kind),{footprint,bottom,top}=rig.size;
  var root=site.actor=new THREE.Group();
  root.visible=false;root.add(rig.model);scene.add(root);
  if(site.resident){
    // Residents keep the STEP13 envelope (at most ~1 road width); the tint and a small badge mark them,
    // and the ground ring only appears when one is selected (focusRing).
    root.scale.setScalar(RESIDENT_SCALE);
    BattleScenery.tintResident(rig.body);
    root.add(BattleScenery.residentBadge(top+.14));
    // The tap box is wider than the slim body and reaches up over the badge, so taps on what is drawn land.
    mountTargetHit(site,root,Math.max(.9,footprint*1.05),top-bottom+.34,bottom);
  }else mountTargetHit(site,root,Math.max(.47,footprint*.86),top-bottom+.05,bottom);
  if(site.kind==='boss'){
    var aura=site.aura=new THREE.Mesh(bossAuraGeometry,bossAuraMaterial);
    aura.rotation.x=-Math.PI/2;aura.position.y=.019;root.add(aura);
  }
}
function mountTarget(site){
  site.button=document.createElement('button');site.button.type='button';
  site.button.className='build-target';
  site.button.dataset.kind=site.kind;site.button.hidden=true;
  site.button.addEventListener('click',()=>chooseTarget(site));
  buildTargets.appendChild(site.button);
  if(!site.enemy){
    site.vitals=document.createElement('div');site.vitals.className='resident-vitals';site.vitals.hidden=true;
    site.vitals.setAttribute('aria-hidden','true');
    site.vitals.innerHTML='<progress class="imp-hp"></progress><span class="unit-hp-value" hidden></span><span class="unit-name" hidden></span>';
    buildTargets.appendChild(site.vitals);
  }
}
function tickResidents(dt){
  var returned=false;
  for(var npc of residents){
    if(!npc.hp){
      if(battleTime+1e-7<npc.respawnAt)continue;
      var spec=TD.residentRebirth(npc.kind,residents.filter(other=>other!==npc).map(other=>other.kind));
      if(spec.kind!==npc.kind){
        npc.actor.removeFromParent();
        npc.kind=spec.kind;mountActor(npc);npc.button.dataset.kind=npc.kind;
      }
      TD.spawnResident(npc,TD.residentReturn(npc,npc.start,residentNodes,residents));
      Object.assign(npc,spec,{life:npc.life+1,id:++battleEntityId,maxHp:spec.hp,
        lastHit:undefined,lastX:undefined,lastZ:undefined,stride:0,movedAt:undefined});
      returned=true;
    }
    TD.walkResident(npc,dt,battleTime);worldPosition(npc);
  }
  if(returned)saveGame();
}
function damageResident(npc,damage,x,z){
  if(!npc.hp)return false;
  npc.hp=Math.max(0,npc.hp-damage);
  npc.lastHit=Math.round(battleTime*1000);
  if(npc.hp){
    npc.fleeUntil=battleTime+2;
    npc.fromR=z/CELL+(battleMap.height-1)/2;npc.fromC=x/CELL+(battleMap.width-1)/2;
    if(npc.next&&Math.hypot(npc.next.r-npc.fromR,npc.next.c-npc.fromC)<Math.hypot(npc.at.r-npc.fromR,npc.at.c-npc.fromC))
      [npc.at,npc.next]=[npc.next,npc.at];
  }else{
    retireTarget(npc);
    npc.actor.visible=false;npc.respawnAt=battleTime+TD.residentRespawn;
    var slot=battleMap.id+':'+npc.slot;
    if(!workshop.residentBounties.includes(slot)){
      workshop.residentBounties.push(slot);
      postWorkshop('workshopResidentBounty',npc.coins);
    }
    showToast('residentDefeated',npc.kind);saveGame();
  }
  return true;
}
function retireTarget(site){
  if(focusTarget===site)focusTarget=null;
  site.button.hidden=true;
  if(document.activeElement===site.button)renderer.domElement.focus({preventScroll:true});
}
function lootCopy(reward){
  if(reward.type==='coins')return text('salvageCoins',reward.value);
  return reward.type==='tool'?text('salvageTool',shopName(reward.value)):text('salvagePlot');
}
function damageStructure(site,damage){
  if(!site.hp)return false;
  site.hp=Math.max(0,site.hp-damage);
  site.lastHit=Math.round(battleTime*1000);
  (structureProgress[battleMap.id]??={})[site.cell]=site.hp;
  if(site.hp)return true;
  retireTarget(site);
  site.hit.removeFromParent();
  BattleScenery.dispose(site.model);site.model=null;site.button.remove();site.vitals.remove();
  var {type,value}=site.reward;
  if(type==='tool'){salvage.tools[value]=(salvage.tools[value]||0)+1;renderTools();}
  if(type==='coins')postWorkshop('workshopStructure',value);
  lockedCells.delete(plotKey(site.cell));
  updateTileLockedVisuals(true);
  if(!reducedMotion.matches)spawnParticles(site.x,.32,site.z,0xecc784,15,'pixelHit');
  showToast('structureBroken',site.kind,type,value);
  saveGame();
  return true;
}
function postWorkshop(kind,delta){
  if(delta===0)return;
  workshop.balance+=delta;
  workshop.entries.push({kind,delta});
  if(workshop.entries.length>200)workshop.entries.splice(0,workshop.entries.length-200);
  updateCoinsUI();
  if(workshopOverlay.classList.contains('show'))renderWorkshop();
}
function advanceWorkshop(qualified){
  postWorkshop('workshopSupply',WORKSHOP_GRANT);
  if(qualified)postWorkshop('workshopBonus',4);
  if(decree==='harvest')postWorkshop('workshopHarvest',4);
}
function closeWorkshopAccount(){
  postWorkshop('workshopExpired',-workshop.balance);
  hideWorkshop(false);
}

var raidActors=document.getElementById('imp-container');
var raidHud=document.getElementById('raid-hud'),bossHud=document.getElementById('boss-hud');
var battleSpeedControls=document.getElementById('battle-speed');
var raidFlash=document.getElementById('raid-screen');
var raidBursts=document.getElementById('raid-bursts');
var mapVeil=document.getElementById('map-veil'),mapTransition=null;
var MAP_COVER_MS=240,MAP_REVEAL_MS=380;
var speedControl=document.getElementById('battle-speed');
var speedButtons=Array.from(speedControl.querySelectorAll('button'));

function renderBattleSpeed(){
  var cap=TD.speedCap(challengeProgress.levels.stars);
  speedButtons.forEach(function(button){
    var rate=Number(button.dataset.speed),locked=rate>cap;
    button.setAttribute('aria-disabled',String(locked));
    button.setAttribute('aria-pressed',String(rate===battleSpeed));
    button.title=text(locked?(rate===2?'speedUnlockTwo':'speedUnlockThree'):'speedOption',rate);
    button.setAttribute('aria-label',button.title);
  });
}
function setBattleSpeed(rate){
  battleSpeed=rate;
  document.documentElement.style.setProperty('--battle-pace',rate);
  combatMotions.forEach(function(motion){motion.updatePlaybackRate(rate);});
  playingSounds.forEach(function(clip,name){if(battleSounds.has(name))clip.playbackRate=rate;});
  renderBattleSpeed();
}
speedButtons.forEach(function(button){
  button.addEventListener('click',function(){
    if(!canPlay()||activeDialog())return;
    if(button.getAttribute('aria-disabled')==='true'){
      showToast(Number(button.dataset.speed)===2?'speedUnlockTwo':'speedUnlockThree');
      return;
    }
    setBattleSpeed(Number(button.dataset.speed));
  });
});
function animateCombatEffect(el,frames,options){
  var motion=el.animate(frames,options);
  if(!mode)return motion;
  motion.playbackRate=battleSpeed;combatMotions.add(motion);
  var forget=function(){combatMotions.delete(motion);};
  motion.finished.then(forget,forget);
  return motion;
}

function resetRaid(firstAt){
  clearClassicCombat();
  actorTraffic=TD.actorTraffic();trafficAt=0;
  raidImps.forEach(function(imp){imp.actor?.removeFromParent();imp.button?.remove();});
  focusTarget=null;
  raid=null;raidImps=[];raidWarning=false;raidNextAt=firstAt;raidBannerUntil=0;
  battleTime=0;battleWave=0;raidActors.replaceChildren();
  blockedPlots.clear();releasedPlots.clear();
  raidBursts.replaceChildren();
  raidBanner.hidden=raidHud.hidden=bossHud.hidden=battleSpeedControls.hidden=true;
  raidWrapper.classList.remove('raid-active');
  raidFlash.className='';
  raidShakeMotion?.cancel();
  raidSignals.forEach(function(signal){signal.stop();});raidSignals.clear();
}
function persistRaid(){
  if(mode==='endless'&&!mergeInProgress)saveGame();
  else persistGame();
}
function playRaidSignal(roar){
  if(muted||raidAudio?.state!=='running')return;
  raidSignals.forEach(function(signal){signal.stop();});raidSignals.clear();
  var now=raidAudio.currentTime,speed=battleSpeed,duration=(roar?1.3:1.95)/speed;
  var signal=raidAudio.createOscillator(),filter=raidAudio.createBiquadFilter(),gain=raidAudio.createGain();
  signal.type='sawtooth';
  filter.type='lowpass';filter.frequency.value=roar?410:1380;filter.Q.value=roar?7:1;
  if(roar){
    signal.frequency.setValueAtTime(67,now);
    signal.frequency.exponentialRampToValueAtTime(116,now+.19/speed);
    signal.frequency.exponentialRampToValueAtTime(33,now+duration);
    filter.frequency.setValueAtTime(540,now);
    filter.frequency.exponentialRampToValueAtTime(145,now+duration);
  }else{
    [400,770,400,770,400].forEach(function(f,i){signal.frequency.linearRampToValueAtTime(f,now+i*.43/speed);});
  }
  gain.gain.setValueAtTime(.001,now);
  gain.gain.exponentialRampToValueAtTime(roar?.14:.065,now+.12/speed);
  gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  signal.connect(filter).connect(gain).connect(raidAudio.destination);
  raidSignals.add(signal);
  signal.onended=function(){raidSignals.delete(signal);signal.disconnect();filter.disconnect();gain.disconnect();};
  signal.start();signal.stop(now+duration);
}
function shakeRaid(strong){
  if(!raidShake||reducedMotion.matches)return;
  raidShakeMotion?.cancel();
  var distance=strong?7:2;
  var frames=[[0,0],[-1,.4],[.9,-.6],[-.7,-.25],[.45,.3],[-.24,0],[0,0]];
  raidShakeMotion=animateCombatEffect(document.getElementById('app'),frames.map(function([x,y]){
    return {transform:'translate('+x*distance+'px,'+y*distance+'px)'};
  }),{duration:strong?540:270});
}
function raidMessage(key,kind,until){
  setCopy(raidBanner,key);raidBanner.dataset.kind=kind;raidBanner.hidden=false;raidBannerUntil=until;
}
var heroButton=document.getElementById('shopkeeper'),earlyButton=document.getElementById('td-early');
var recycleButton=document.getElementById('td-recycle');
var enemyNames={imp:'impName',heavy:'heavyName',flying:'flyingName',elite:'eliteName',boss:'bossName'};
function raidEnemyName(kind){return text(enemyNames[kind]||kind);}
function raidLabel(id,key,...args){
  var el=document.getElementById(id);
  if(el.textContent!==text(key,...args))setCopy(el,key,...args);
}
function updateRaidHud(pace=RUSH_PACES[0]){
  battleSpeedControls.hidden=raidHud.hidden;
  var next=raid?.number||(mode==='endless'?raidWave+1:battleWave+1),limit=run?.level&&!run.seconds?TD.wavesFor(run.level):0;
  raidLabel('raid-wave','raidWaveLabel',next,limit);
  raidLabel('battle-map-name','mapNames',battleMap.id);
  if(raid){
    var pending=raid.batches.slice(raid.batch).reduce(function(total,b){return total+b.length;},0);
    raidLabel('raid-left','raidBatch',raid.batch,raid.batches.length,raidImps.length+pending);
  }else raidLabel('raid-left','raidBreak',Math.max(0,Math.ceil((raidNextAt-battleTime)/pace.cadence)));
  renderPatience();
  var boss=raidImps.find(function(imp){return imp.kind==='boss';});
  bossHud.hidden=!boss;
  if(boss){
    raidLabel('boss-health-text','bossHealth',Math.ceil(boss.hp),boss.maxHp);
    var bar=document.getElementById('boss-health');
    if(bar.max!==boss.maxHp)bar.max=boss.maxHp;
    bar.value=boss.hp;
  }
  earlyButton.hidden=mode!=='endless';
  earlyButton.disabled=!endlessWaveCleared||!!raid||raidWarning||defeatedShopkeeper;
}
var patienceBox=document.getElementById('offer-patience');
function renderPatience(){
  var show=offerRequestsOn()&&!run?.done&&!defeatedShopkeeper&&(offerRequest||offerPenalty);
  patienceBox.hidden=!show;
  offeringButton.toggleAttribute('data-wanted',!!(show&&offerRequest));
  if(!show)return;
  var tier=offerRequest?.tier,secs=offerRequest?Math.ceil(offerRequest.left/1000):0;
  var state=!offerRequest?'lost':raid?'paused':offerRequest.left<=5000?'warn':'run';
  if(patienceBox.dataset.state!==state)patienceBox.dataset.state=state;
  var key=state==='lost'?['patienceLost',offerPenalty.length]:[state==='paused'?'patiencePaused':'patienceWant',tier,secs];
  raidLabel('offer-patience-text',...key);
  var secsText=offerRequest?secs+'s':'+'+offerPenalty.length,secsEl=document.getElementById('offer-patience-secs');
  if(secsEl.textContent!==secsText)secsEl.textContent=secsText;
  var img=patienceBox.firstElementChild,src=offerRequest?pieceIcon(tier):PixelArt.icon('time');
  if(img.getAttribute('src')!==src)img.src=src;
  var bar=document.getElementById('offer-patience-bar'),value=offerRequest?offerRequest.left/1000:0;
  if(Math.abs(bar.value-value)>.05)bar.value=value;
}
function startWarning(){
  if(defeatedShopkeeper||hero.hp<=0||run?.done)return;
  raidWarning=true;raidFlash.className='raid-warning';
  raidMessage('raidBanner','warning',0);playRaidSignal(false);
}
function startRaidWave(){
  if(defeatedShopkeeper||hero.hp<=0||run?.done)return;
  battleWave++;
  var number=mode==='endless'?++raidWave:battleWave;
  var rank=1+(run?.level?TD.band(run.level):Math.min(3,Math.floor((number-1)/3)));
  raid={number:number,rank:rank,batches:TD.wavePlan(number,rank),batch:0,nextBatch:battleTime,defeated:0,earned:0,bossDrop:null,bossWon:false};
  raidWarning=false;raidFlash.className='';raidBanner.hidden=true;
  if(offerPenalty){raid.penalty=offerPenalty;offerPenalty=null;spawnOfferPenalty(raid.penalty);}
  raidWrapper.classList.add('raid-active');persistRaid();
}
function spawnRaidBatch(pace){
  var kinds=raid.batches[raid.batch++],boss=kinds.includes('boss');
  raid.nextBatch=battleTime+3;
  kinds.forEach(function(kind,i){spawnRaider(kind,battleTime+i*.46/pace.cadence);});
  if(boss){
    raidBosses++;persistRaid();
    raidMessage('bossIncoming','boss',battleTime+3.2);raidFlash.className='raid-boss-flash';
    playRaidSignal(true);shakeRaid(true);shiftBattlefield(3+Math.floor(Math.random()*3));
    showToast('bossShuffle');
  }else{playSound('warning');shakeRaid(false);}
}
// Penalty raiders from an impatient spirit join the wave 1.2 s in, one every 0.6 s, and pay nothing.
function spawnOfferPenalty(kinds){
  kinds.forEach(function(kind,i){
    var imp=spawnRaider(kind,battleTime+1.2+i*.6);
    imp.penalty=true;imp.coins=0;imp.el.classList.add('imp-penalty');
  });
  showToast('offerPenaltyArrive',kinds.length);
}
function spawnRaider(kind,arrivesAt){
  var imp=TD.enemy(kind,raid.number,raid.rank,mode==='levels'?battleMap:undefined),el=document.createElement('div');
  if(mode==='levels'&&run?.level)imp.hp=imp.maxHp=Math.round(imp.hp*levelHpScale(run.level,battleMap));
  el.className='imp imp-'+kind;el.dataset.kind=kind;el.setAttribute('aria-hidden','true');
  el.innerHTML='<progress class="imp-hp"></progress><span class="unit-hp-value" hidden></span><span class="unit-name" hidden></span><span class="imp-status"></span><span class="imp-possession" hidden><img alt=""><span></span></span>';
  imp.id=++battleEntityId;imp.enemy=true;imp.el=el;imp.bar=el.querySelector('progress');imp.bar.max=imp.bar.value=imp.hp;
  // Classic's additional raiders use the same combat classes as the trial roster.
  imp.combatKind=({raven:'flying',zombie:'heavy'})[kind]||(['heavy','flying','elite','boss'].includes(kind)?kind:'imp');
  imp.speed=TD.classicRaidSpeed(kind,imp.speed,battleMap,raid.number);
  imp.possessionBadge=el.querySelector('.imp-possession');
  imp.possessionBadge.firstElementChild.src=pieceIcon(3);
  imp.arrivesAt=arrivesAt;
  imp.spawnsAt=Infinity;
  imp.queued=true;
  imp.progress=-battleMap.leadIn-1.10;pathPosition(imp);
  el.dataset.arrival='house';
  el.hidden=true;raidActors.appendChild(el);raidImps.push(imp);
  mountActor(imp);mountTarget(imp);
  return imp;
}
function pathPosition(imp){
  Object.assign(imp,TD.routePoint(battleMap,imp.progress));
  worldPosition(imp);
}
function worldPosition(imp){
  imp.x=(imp.c-(battleMap.width-1)/2)*CELL;
  imp.z=(imp.r-(battleMap.height-1)/2)*CELL;
}
function showArrivals(){
  for(var imp of raidImps){
    if(battleTime<imp.arrivesAt)continue;
    if(imp.queued){
      if(!TD.raidEntryOpen(raidImps.filter(e=>!e.queued),imp,imp.progress))break;
      imp.queued=false;
    }
    if(imp.progress < -battleMap.leadIn+1e-7 && battleTime<imp.spawnsAt){
      imp.el.hidden=reducedMotion.matches;
      continue;
    }
    if(imp.spawnsAt===Infinity)imp.spawnsAt=battleTime;
    imp.el.hidden=false;
    if(imp.el.dataset.arrival)delete imp.el.dataset.arrival;
  }
}
function combatUnpaused(){
  var dialog=activeDialog();
  return !dialog||(run?.seconds&&(dialog===offeringDialog||dialog===workshopOverlay));
}
function tickRaid(dt,now=combatNow,draw=true,deadline=false){
  if(defeatedShopkeeper||hero.hp<=0||run?.done||mapTransition)return;
  var pace=finalRush((run?.deadline??Infinity)-now);
  if(!draw||combatUnpaused()){
    battleTime+=dt;
    tickResidents(dt);
    var rushTime=dt*(pace.cadence-1);
    if(raid)raid.nextBatch-=rushTime;
    else raidNextAt-=rushTime;
    if(raidBannerUntil&&battleTime>=raidBannerUntil){raidBanner.hidden=true;raidBannerUntil=0;}
    if(!deadline&&!raid&&battleTime>=raidNextAt-5&&!raidWarning)startWarning();
    if(!deadline&&!raid&&battleTime>=raidNextAt)startRaidWave();
    if(raid){
      if(raid.batch<raid.batches.length&&battleTime>=raid.nextBatch)spawnRaidBatch(pace);
      showArrivals();
    }
    var combatState=syncClassicCombat();
    combatState.pace=pace.speed;
    combatState.combat.advanceStep(function(imp){
      imp.escaped=true;
      if(raid&&!defeatedShopkeeper&&!run?.done){worldPosition(imp);reachShop(imp);}
    });
    if(classicCombat===combatState){
      raidImps.forEach(worldPosition);
      if(focusTarget?.enemy&&!activeEnemy(focusTarget))focusTarget=null;
      if(raid&&!mergeInProgress&&raid.pendingShift?.length)raid.pendingShift.splice(0).forEach(shiftBattlefield);
    }
    if(!defeatedShopkeeper&&!run?.done){
      if(raid&&!mergeInProgress&&!raidImps.length&&raid.batch===raid.batches.length)endWave(deadline);
      if(!deadline&&!mapTransition&&!run?.done)fireTowers();
    }
  }
  if(draw){
    if(!defeatedShopkeeper&&!run?.done)updateRaidHud(pace);
    if(mode)drawBattle();
  }
}
function raidBurst(at,boss){
  var burst=document.createElement('div');burst.className='raid-burst'+(boss?' boss-burst':'');
  burst.style.left=at.x+'px';burst.style.top=at.y+'px';raidBursts.appendChild(burst);
  ClassicArt.effect(boss?'plasma':'collect',raidBursts,at,boss?238:98,boss?1020:500,animateCombatEffect);
  var amount=boss?13:4;
  var last;
  for(var i=0;i<amount;i++){
    var el=document.createElement('img'),angle=i*2.39996;
    var radius=(boss?125:45)*(.5+Math.random()*.5),x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;
    el.src=PixelArt.icon('coin');el.alt='';el.className='raid-splash-coin';burst.appendChild(el);
    last=animateCombatEffect(el,[
      {transform:'translate(0,0) scale(.68)',opacity:1},
      {transform:'translate('+x+'px,'+(y*.6-radius)+'px) scale(1)',opacity:1,offset:.46},
      {transform:'translate('+x*1.3+'px,'+(y+(boss?105:18))+'px) rotate('+(i*19)+'deg) scale(.64)',opacity:0}
    ],{duration:boss?1250:520,easing:'cubic-bezier(.2,.65,.35,1)',delay:i%6*23,fill:'both'});
  }
  var remove=function(){burst.remove();};
  last.finished.then(remove,remove);
}
function activeEnemy(imp){
  return classicCombat ? classicCombat.combat.enemy(imp) : !!imp.el&&imp.spawnsAt<=battleTime;
}
function activeEnemies(){return raidImps.filter(activeEnemy);}
function classicTower(cell){
  if(cell==null)return null;
  var tower=board[rowOf(cell)]?.[colOf(cell)];
  return tower?.tier&&tower.mesh.parent===itemGroup&&buildable(cell)?tower:null;
}
function classicAttackRange(cell){
  var tower=classicTower(cell);
  return tower?TrialCombat.rules[tower.tier].reach+(battleMap.high.includes(cell)?.5:0):0;
}
function clearClassicCombat(){
  if(classicCombat)for(var tower of classicCombat.board.values())tower.mesh.userData.yaw=0;
  classicCombat?.combat.clear();
  classicEffects?.clear();
  classicCombat=classicEffects=null;
}
function syncClassicCombat(){
  if(classicCombat?.map!==battleMap){
    clearClassicCombat();
    var state=classicCombat={map:battleMap,board:new Map(),targetIds:new Set(),shots:[],kills:0,pace:1,coverageRing:true,
      available:cell=>!!classicTower(cell),range:classicAttackRange};
    state.combat=TrialCombat.create(state,classicTower,{
      arrived:imp=>!!imp.el&&imp.spawnsAt<=battleTime+1e-7,
      queue:true,moving:imp=>!imp.queued||imp.spawnsAt<=battleTime,
      entrySpeed:imp=>imp.spawnsAt===Infinity?Math.max(1.45,imp.speed):null,
      pace:()=>state.pace,
      power:tier=>TOWER_POWER[tier]||1,
      worldTiming:spec=>({interval:1000/spec.rate,travel:spec.type==='beam'||spec.type==='gold'?0:spec.type==='homing'?360:240}),
      damage:applyTowerDamage
    });
    classicEffects=TrialEffects.create(scene,({r,c})=>cellPos(r,c),camera,
      shot=>shot.source.mesh.parent&&shot.source.mesh.userData.visual,renderer.domElement);
  }
  classicCombat.time=Math.round(battleTime*1000);
  classicCombat.enemies=raidImps.slice();
  classicCombat.worldTargets=[...residents,...structures];
  for(var site of structures){
    site.r=site.z/CELL+(battleMap.height-1)/2;site.c=site.x/CELL+(battleMap.width-1)/2;
  }
  classicCombat.board.clear();
  for(var cell of buildPlots()){
    var tower=classicTower(cell);
    if(tower)classicCombat.board.set(cell,tower);
  }
  classicCombat.targetIds.clear();
  if(focusTarget)classicCombat.targetIds.add(focusTarget.id);
  return classicCombat;
}
function fireTowers(){
  var state=syncClassicCombat();
  state.shots.length=0;
  state.combat.start(classicAttackRange,()=>({}));
  for(var [cell,tower] of state.board){
    var target=tower.aim;
    tower.mesh.userData.yaw=target?Math.atan2(target.c-colOf(cell),target.r-rowOf(cell)):0;
  }
  if(!reducedMotion.matches)for(var shot of state.shots)ShopVisuals.strike(shot.source.mesh.userData.visual,idleT);
}
function applyTowerDamage(target,damage,tier,shot){
  if(target.enemy)damageEnemy(target,damage,tier!==0);
  else if(target.resident){
    var origin=cellPos(shot.origin.r,shot.origin.c);
    damageResident(target,damage,origin.x,origin.z);
  }else damageStructure(target,damage);
  if(tier&&!muted)TowerAudio.hit(raidAudio,tier,battleSpeed);
}
function damageEnemy(imp,damage,paid=true){
  if(!imp.el)return;
  var before=imp.hp;
  imp.hp=Math.max(0,imp.hp-damage);
  imp.bar.value=imp.hp;
  if(imp.kind==='boss'){
    for(var step=3;step>0;step--){
      var cut=imp.maxHp*step/4;
      if(before>cut&&imp.hp<=cut)shiftBattlefield(1);
    }
  }
  if(imp.hp>0)return;
  if(imp.penalty)paid=false;
  else{raid.defeated++;raid.earned+=imp.coins;}
  if(paid)postWorkshop('workshopRaidBounty',RAID_BOUNTY[imp.combatKind]??RAID_BOUNTY[imp.kind]);
  if(paid&&imp.kind!=='boss')chargeFromKill(imp);
  if(mode==='blitz')run.score+=imp.coins*10;
  dismissEnemy(imp,true);
  if(imp.kind==='boss'){
    var drops=['shuffle','rainbow'];
    raid.bossDrop=drops[Math.floor(Math.random()*drops.length)];raid.bossWon=true;
    salvage.tools[raid.bossDrop]=(salvage.tools[raid.bossDrop]||0)+1;renderTools();
    raidMessage('bossDown','victory',battleTime+4);shakeRaid(true);playSound('bossDown');
  }else playSound('banish');
  persistRaid();
}
var shockResolving=false;
function chargeFromKill(imp){
  if(shockResolving)return; // a shock must not refill itself
  var gain=Math.min(KILL_ENERGY[imp.kind]??KILL_ENERGY_BASE,WAVE_ENERGY_CAP-(raid.energy||0),100-hero.energy);
  if(gain<=0)return;
  raid.energy=(raid.energy||0)+gain;hero.energy+=gain;
  if(hero.energy===100)showToast('shockCharged');
}
function dismissEnemy(imp,defeated){
  if(!reducedMotion.matches){
    var at=centerOf(imp.el);
    if(defeated)raidBurst(at,imp.kind==='boss');
    else spawnParticles(imp.x,.35,imp.z,0xfa6476,12,'spark_04');
  }
  retireTarget(imp);
  imp.actor.removeFromParent();imp.button.remove();
  imp.el.remove();imp.el=null;raidImps.splice(raidImps.indexOf(imp),1);
}
function reachShop(imp){
  var damage=Math.min(hero.hp,imp.damage);
  hero.hp-=damage;
  dismissEnemy(imp,false);
  showToast('heroHit',imp.kind,damage);playSound('hit');shakeRaid(false);
  if(hero.hp>0){persistRaid();return;}
  defeatedShopkeeper=true;
  if(mode==='endless'){
    closeWorkshopAccount();
    endlessWaveCleared=false;
    // A merge can block a board snapshot, but must never block saving a defeat.
    if(endlessSave)Object.assign(endlessSave,{heroHp:0,battleEnded:true,canRushWave:false,workshop:structuredClone(workshop)});
    restoreBattlefield();resetRaid(Infinity);persistRaid();
    showModal('heroLost');
  }else if(run.level)finishLevel('heroLost');
  else finishBlitz();
}
function endWave(deadline=false){
  if(!raid||defeatedShopkeeper||hero.hp<=0||run?.done)return;
  var result=raid,total=result.batches.reduce(function(n,batch){return n+batch.length;},0);
  var {reward,qualified}=TD.waveSettlement(result.defeated,total,result.earned,false);
  raid=null;
  if(mode==='endless')endlessWaveCleared=true;
  restoreBattlefield();
  classicCombat?.combat.clear();
  raidWrapper.classList.remove('raid-active');raidFlash.className='';bossHud.hidden=true;
  raidNextAt=battleTime+(mode==='endless'?60:mode==='levels'&&run.seconds?3:5);
  raidMessage(result.bossWon?'bossDown':qualified?'raidVictory':'raidSurvived','victory',battleTime+2.8);
  if(mode==='blitz')run.score+=reward*10;
  if(result.bossWon&&mode==='endless')startMapTransition(swapEndlessMap,performance.now());
  if(result.bossDrop)showToast('bossLoot',result.bossDrop);
  if(run?.level){
    if(!run.seconds||qualified)run.cleared++;
    if(!run.seconds&&run.cleared>=TD.wavesFor(run.level)){finishLevel();return;}
  }
  if(!deadline)advanceWorkshop(qualified);
  persistRaid();
}
function drawBattle(alpha=1){
  camera.updateMatrixWorld();
  var combat=classicCombat?.map===battleMap?classicCombat:syncClassicCombat();
  var possession=combat.combat.possession,now=Math.round(battleTime*1000);
  var width=renderer.domElement.clientWidth,height=renderer.domElement.clientHeight;
  var point=new THREE.Vector3();
  function at(el,x,y,z,feet){
    point.set(x,y,z).project(camera);
    el.style.transform='translate3d('+((point.x+1)*width/2)+'px,'+((1-point.y)*height/2)+'px,0) translate(-50%,'+(feet?'-87%':'-50%')+')';
  }
  var finish=plotPos(battleMap.path.at(-1));
  at(heroButton,finish.x,.42,finish.z,true);
  for(var [cell,button] of lockButtons){
    var plot=plotPos(cell);
    at(button,plot.x,0,plot.z,false);
    button.hidden=!!(armedTool||defeatedShopkeeper||run?.done)||Math.abs(point.x)>.97||Math.abs(point.y)>.97;
    var label=text('unlockPlot',rowOf(cell)+1,colOf(cell)+1,plotUnlockCost(cell));
    if(button.textContent!==label)button.textContent=label;
  }
  function vitals(el,unit){
    var selected=focusTarget===unit,bar=el.firstElementChild,value=bar.nextElementSibling,name=value.nextElementSibling;
    el.classList.toggle('unit-selected',selected);
    if(bar.max!==unit.maxHp)bar.max=unit.maxHp;
    if(bar.value!==unit.hp)bar.value=unit.hp;
    bar.hidden=unit.kind==='boss';
    value.hidden=!selected||bar.hidden;
    name.hidden=!selected;
    if(selected){
      var label=Math.ceil(unit.hp)+' / '+unit.maxHp;
      if(value.textContent!==label)value.textContent=label;
      var title=unit.enemy?raidEnemyName(unit.kind):text(unit.kind);
      if(name.textContent!==title)name.textContent=title;
    }
  }
  var furthest=0,moving=[];
  function addBody(site,x,z,heading){
    var r0=(battleMap.height-1)/2,c0=(battleMap.width-1)/2;
    moving.push({id:site.id,r:z/CELL,c:x/CELL,heading:heading,
      radius:TD.raidRadius(site),canStand:(r,c)=>TD.residentCanStand(battleMap,r+r0,c+c0)});
  }
  for(var npc of residents)if(npc.hp){
    addBody(npc,npc.x,npc.z,npc.next?Math.atan2(npc.next.c-npc.c,npc.next.r-npc.r):npc.rig.model.rotation.y);
  }
  var standing=actorTraffic(moving,battleTime-trafficAt);
  trafficAt=battleTime;
  for(var npc of residents){
    var spot=standing.get(npc.id);
    npc.trafficWaiting=!spot;
    if(spot)drawActor(npc,spot.c*CELL,spot.r*CELL);
    else npc.actor.visible=false;
    npc.vitals.hidden=!(spot&&(focusTarget===npc||now-npc.lastHit<1800));
    if(!npc.vitals.hidden){
      vitals(npc.vitals,npc);
      at(npc.vitals,npc.actor.position.x,npc.actor.position.y+npc.rig.size.top*RESIDENT_SCALE+.30,npc.actor.position.z,false);
    }
  }
  for(var site of structures){
    if(!site.hp||!site.vitals)continue;
    site.vitals.hidden=!(focusTarget===site||now-site.lastHit<1800);
    if(!site.vitals.hidden){
      vitals(site.vitals,site);
      at(site.vitals,site.x,site.hit.position.y+site.hit.scale.y*.5+.04,site.z,false);
    }
  }
  raidImps.forEach(function(imp){
    imp.actor.visible=!imp.el.hidden;
    if(!imp.actor.visible)return;
    if(battleTime>=imp.spawnsAt)furthest=Math.max(furthest,imp.progress);
    var spot=imp.previousProgress!=null&&Math.abs(imp.progress-imp.previousProgress)<.25?
      TD.routePoint(battleMap,lerp(imp.previousProgress,imp.progress,alpha)):imp;
    var x=(spot.c-(battleMap.width-1)/2)*CELL,z=(spot.r-(battleMap.height-1)/2)*CELL;
    var held=possession?.host===imp&&possession.start!=null;
    var bite=held?TrialActors.biteMotion(possession.biteAt,now):0;
    drawActor(imp,x,z,held,bite);
    vitals(imp.el,imp);
    var status=(imp.wind?.until>now||imp.slow.some(f=>f.until>now)?'slow':'')+(imp.poison?' poison':'');
    if(imp.el.dataset.status!==status)imp.el.dataset.status=status;
    var badge=imp.possessionBadge;
    badge.hidden=possession?.host!==imp;
    if(!badge.hidden){
      var remaining=held?Math.max(0,possession.until-now):0;
      badge.toggleAttribute('data-strike',bite>0);
      badge.title=text(held?'possessedHost':'possessionWindup');
      badge.style.setProperty('--hold',held?remaining/(possession.until-possession.start):1);
      var value=held?(remaining/1000).toFixed(1):'…';
      if(badge.lastElementChild.textContent!==value)badge.lastElementChild.textContent=value;
    }
    at(imp.el,x,imp.actor.position.y+imp.rig.size.top+.07,z,false);
  });
  drawSelection(point,width,height);
  var selectedCell=selected?plotIndex(selected.r,selected.c):null;
  combat.time=now;
  combat.state=combatUnpaused()&&!mapTransition&&!document.hidden?'battle':'paused';
  if(rangeRing){
    var tower=classicTower(selectedCell);
    rangeRing.visible=!!tower&&!TrialCombat.rules[tower.tier].angle&&!(tower.aim?.hp>0);
  }
  classicEffects.draw(combat,selectedCell,!reducedMotion.matches,Math.min(1,combatRemainder/COMBAT_STEP),performance.now());
  var fear=TD.fear(hero.hp,furthest,battleMap.path.length-1);
  if(heroButton.dataset.fear!==fear){
    heroButton.dataset.fear=fear;heroButton.querySelector('.hero-body').src=keeperFrames[fear];
  }
  heroButton.classList.toggle('hero-ready',hero.energy===100);
  var giftWait=offeringWait(),canCast=hero.energy===100&&activeEnemies().length>0;
  heroButton.classList.toggle('hero-offer',!!preparedOffering&&!giftWait);
  var label=(canCast?text('heroCast'):preparedOffering&&giftWait?text('offerWait',giftWait):
    text(preparedOffering?'offeringDeliver':'heroOffer'))+' · '+text(fear);
  if(heroButton.getAttribute('aria-label')!==label)heroButton.setAttribute('aria-label',label);
  document.getElementById('hero-health').value=hero.hp;
  document.getElementById('hero-energy').value=hero.energy;
  updateText('hero-health-text',hero.hp+' / 10');
}
function drawActor(site,x,z,held,bite){
  var {actor,rig}=site,dx=x-(site.lastX??x),dz=z-(site.lastZ??z),stride=Math.hypot(dx,dz);
  if(stride>.0001){
    site.stride=(site.stride||0)+stride;site.movedAt=battleTime;
    rig.model.rotation.y=Math.atan2(dx,dz);
  }
  if(site.enemy&&(held||site.lastX===undefined||site.wasHeld)){
    var next=TD.routePoint(battleMap,site.progress+(held?-.04:.04));
    rig.model.rotation.y=Math.atan2(next.c-site.c,next.r-site.r);
  }
  site.wasHeld=held;
  site.lastX=x;site.lastZ=z;
  var pad=site.resident?tilesByPlot.get(plotIndex(Math.round(z/CELL+(battleMap.height-1)/2),
    Math.round(x/CELL+(battleMap.width-1)/2)))?.userData.pad:null;
  var ground=site.groundY=BattleScenery.groundAt(scenery,x,z,pad);
  actor.position.set(x,ground,z);
  if(!site.enemy||battleTime>=site.spawnsAt)actor.visible=true;
  ClassicArt.poseActor(rig,site.stride||0,battleTime,battleTime-(site.movedAt??-1)<.09,!reducedMotion.matches,bite);
  TrialActors.ground(rig,actor,ground);
  if(site.aura)site.aura.position.y=ground-actor.position.y+.019;
}
function sceneTargets(){return structures.concat(residents,raidImps);}
function drawSelection(point,width,height){
  var tower=selectedTower(),target=focusTarget,enabled=!armedTool&&!defeatedShopkeeper&&!run?.done;
  function describe(site){
    return text('structureHP',Math.ceil(site.hp),site.maxHp)+(site.reward?' · '+lootCopy(site.reward):'');
  }
  for(var site of sceneTargets()){
    if(!site.button)continue;
    var pos=site.actor?.position||site;
    var y=site.hit.position.y+(pos.y??0);
    point.set(pos.x,y,pos.z).project(camera);
    site.button.hidden=!enabled||!targetAvailable(site)||Math.abs(point.x)>.98||Math.abs(point.y)>.98;
    if(site.button.hidden)continue;
    var label=site.enemy?raidEnemyName(site.kind):text(site.kind);
    if(site.button.textContent!==label)site.button.textContent=label;
    var status=site.possessed?'hostImmune':'';
    site.button.dataset.combatStatus=status;
    var full=label+' · '+describe(site)+(status?' · '+text(status):'');
    if(site.button.getAttribute('aria-label')!==full)site.button.setAttribute('aria-label',full);
    site.button.setAttribute('aria-pressed',String(target===site));
    site.button.style.transform=`translate3d(${(point.x+1)*width*.5}px,${(1-point.y)*height*.5}px,0) translate(-50%,-50%)`;
  }
  focusRing.visible=!!(target&&enabled&&!target.trafficWaiting);
  if(focusRing.visible){
    var pos=target.actor?.position||target;
    focusRing.position.set(pos.x,(target.groundY??pos.y??-.16)+.028,pos.z);
    focusRing.scale.setScalar(target.kind==='boss'?1.3:1);
  }
  selectionInfo.hidden=!enabled||!(target?.structure||tower);
  recycleButton.hidden=!tower?.tier;
  recycleButton.disabled=!enabled||!tower?.tier||mergeInProgress;
  if(selectionInfo.hidden)return;
  if(tower){
    updateText('selection-name',itemName(tower.tier));
    updateText('selection-detail',tower.tier?text('selectionRange',classicAttackRange(plotIndex(selected.r,selected.c)))+
      ' · '+text(tower.tier===3?'possessionTiming':'attackCooldown',TrialCombat.rules[tower.tier].cool/1000):'');
  }else{
    updateText('selection-name','');
    updateText('selection-detail','');
  }
}
// Opens the nearest locked (not crack-blocked, not structure-occupied) plot so a displaced piece keeps a place.
function reopenPlotFor(from){
  var standing=new Set(structures.filter(site=>site.hp>0).map(site=>site.cell));
  var spare=buildPlots().filter(cell=>plotLocked(cell)&&!blockedPlots.has(cell)&&!standing.has(cell)&&!board[rowOf(cell)][colOf(cell)]);
  var cell=TD.nearest(spare,from,battleMap);
  if(cell!==undefined)lockedCells.delete(plotKey(cell));
  return cell;
}
function fixTowerPlots(animate){
  if(selected)clearSelRing();selected=null;
  var kept=0;
  for(var i of buildPlots()){
    var row=rowOf(i),col=colOf(i),tower=board[row][col];
    if(!tower||buildable(i))continue;
    board[row][col]=null;
    var dest=TD.nearest(freePlots(),i,battleMap);
    if(dest===undefined)dest=reopenPlotFor(i);
    if(dest===undefined){
      // No room left on the board: keep the piece on the shelf instead of destroying it.
      var slot=mode==='endless'&&tower.tier?shelf.indexOf(null):-1;
      if(slot>=0&&slot<shelfSize){
        removeFromScene(tower.mesh);
        shelf[slot]={tier:tower.tier,...TD.funding(tower)};renderShopUI();showToast('shiftShelved',tower.tier);
        continue;
      }
      // Board, locked plots and shelf are all full: the piece keeps its plot and the crack skips it.
      blockedPlots.delete(i);releasedPlots.delete(i);lockedCells.delete(plotKey(i));
      board[row][col]=tower;kept++;
      continue;
    }
    var r=rowOf(dest),c=colOf(dest),from=tower.mesh.position.clone();
    board[r][c]=tower;tower.mesh.userData.r=r;tower.mesh.userData.c=c;
    tower.mesh.position.copy(cellPos(r,c));
    if(animate&&!reducedMotion.matches&&tower.tier)
      flyTo(screenPoint(from),screenPoint(tower.mesh.position),0,tower.tier);
  }
  if(kept)showToast('shiftKept');
  classicCombat?.combat.prune();
}
function shiftBattlefield(count){
  if(mergeInProgress){(raid.pendingShift??=[]).push(count);return;}
  var locks=new Set(battleMap.build.filter(function(cell){return lockedCells.has(plotKey(cell));}));
  var plan=TD.blockedPlots({...battleMap,build:buildPlots()},locks,blockedPlots,releasedPlots,count,Math.random);
  plan.opens.forEach(function(cell){blockedPlots.delete(cell);if(locks.has(cell))releasedPlots.add(cell);});
  plan.blocks.forEach(function(cell){blockedPlots.add(cell);releasedPlots.delete(cell);});
  fixTowerPlots(true);updateTileLockedVisuals();
}
function restoreBattlefield(){
  if(!blockedPlots.size&&!releasedPlots.size)return;
  blockedPlots.clear();releasedPlots.clear();fixTowerPlots(true);updateTileLockedVisuals();
}
function swapEndlessMap(){
  var remaining=battleMap.locks.filter(cell=>lockedCells.has(plotKey(cell))).length,previous=battleMap,pieces=boardPieces();
  clearSelection();cancelCanvasPointer();itemGroup.clear();
  clearClassicCombat();
  // Only move to a map that can hold every piece; prefer the normal random pick among those.
  var pool=TD.classicMaps.slice(0,3),roomy=pool.filter(m=>m.id!==battleMap.id&&m.build.length-m.structures.length>=pieces.length);
  battleMap=roomy.length?roomy[Math.floor(Math.random()*roomy.length)]:TD.chooseMap(1,battleMap.id,Math.random,TD.classicMaps);
  loadStructures();mountStructures();
  board=newBoard();
  setPlotLocks(remaining);
  // Open locked plots (not ones a standing structure occupies) until the pieces fit, instead of deleting them.
  var standing=new Set(structures.filter(site=>site.hp>0).map(site=>site.cell));
  for(var spare of buildPlots()){
    if(freePlots().length>=pieces.length)break;
    if(plotLocked(spare)&&!standing.has(spare))lockedCells.delete(plotKey(spare));
  }
  putItems(pieces,previous);resetCamera();updateTileLockedVisuals();renderShopUI();
  showToast('newBattleMap',battleMap.id);saveGame();
}
function stageMapCamera(){
  camRadius=camTargetRadius*1.12;
  camTheta=camTargetTheta;camPhi=camTargetPhi;camX=camTargetX;camZ=camTargetZ;
  setCameraFromSpherical();drawBattle();
}
function startMapTransition(replace,now){
  if(reducedMotion.matches){replace?.();return 0;}
  cancelCanvasPointer();
  mapTransition={replace:replace,until:now+(replace?MAP_COVER_MS:MAP_REVEAL_MS)};
  mapVeil.style.opacity=replace?'0':'1';mapVeil.hidden=false;
  if(!replace)stageMapCamera();
  return MAP_REVEAL_MS;
}
function finishMapTransition(){
  var replace=mapTransition?.replace;
  mapTransition=null;mapVeil.hidden=true;replace?.();
}
function tickMapTransition(now){
  if(reducedMotion.matches){finishMapTransition();return;}
  var motion=mapTransition;
  if(motion.replace&&now>=motion.until){
    var replace=motion.replace;
    motion.replace=null;motion.until=now+MAP_REVEAL_MS;
    replace();stageMapCamera();
  }
  var left=motion.until-now;
  if(left<=0){finishMapTransition();return;}
  mapVeil.style.opacity=motion.replace?easeOutCubic(1-left/MAP_COVER_MS):Math.pow(left/MAP_REVEAL_MS,2);
}
function offeringWait(){return Math.ceil(offerRemaining/1000);}
function disposeTower(){
  if(!canPlay()||mergeInProgress||armedTool||!selected)return;
  var {r,c}=selected,tower=board[r][c];
  if(!tower?.tier){showToast('rainbowOnly');return;}
  // High tiers cost many merges and recycling refunds nothing, so ask first.
  if(tower.tier>=RECYCLE_CONFIRM_TIER&&!window.confirm(text('recyclePrompt',tower.tier)))return;
  var from=screenPoint(tower.mesh.position);
  var target=centerOf(recycleButton);
  if(!reducedMotion.matches)flyTo(from,target,0,tower.tier);
  clearSelRing();selected=null;
  recyclePiece(r,c);
}
function recyclePiece(r,c){
  removeFromScene(board[r][c].mesh);board[r][c]=null;
  showToast('recycleEmpty');
  playSound('hit');persistRaid();drawBattle();
}
var offeringButton=document.getElementById('td-offering'),offeringDialog=document.getElementById('offering-overlay');
var offeringMatch=document.getElementById('offering-match');
function offeringRecipeFor(tier){return TD.offeringRecipe(tier);}
function renderOffering(){
  offeringButton.toggleAttribute('data-ready',!!preparedOffering);
  offeringButton.querySelector('.offer-art').innerHTML=preparedOffering?
    pieceImage(preparedOffering,'sprite'):artImage(PixelArt.icon('gift'),'sprite');
  offeringButton.querySelector('.offer-count').hidden=!preparedOffering;
  var label=preparedOffering?text('offeringDeliverNamed',itemName(preparedOffering)):text('craftOffering');
  offeringButton.setAttribute('aria-label',label);offeringButton.title=label;
  if(preparedOffering)offeringButton.removeAttribute('aria-haspopup');
  else offeringButton.setAttribute('aria-haspopup','dialog');
  if(!offeringDraft)return;
  var {recipe,tier,candidates}=offeringDraft;
  document.getElementById('offering-art').innerHTML=itemSprite(ITEMS[tier-1]);
  var summary=document.getElementById('offering-recipe');
  setCopy(summary,'offeringOdds',tier,Math.round(recipe.chance*100),recipe.hp,recipe.energy);
  var value=offeringMatch.value;
  offeringMatch.replaceChildren(...candidates.map(function({r,c},i){
    return new Option(text('offeringPlot',r+1,c+1),i);
  }));
  if(value!=='')offeringMatch.value=value;
}
function openOffering(trigger){
  if(!canPlay()||mergeInProgress||armedTool||activeDialog())return;
  if(preparedOffering){showToast('offeringReady');return;}
  var first=selected&&board[selected.r][selected.c],recipe=first&&offeringRecipeFor(first.tier);
  if(!recipe){showToast('offeringPick');return;}
  var candidates=boardPieces().filter(function(piece){
    return piece.tier===first.tier&&(piece.r!==selected.r||piece.c!==selected.c);
  });
  if(!candidates.length){showToast('offeringPair');return;}
  offeringDraft={source:{...selected},tier:first.tier,recipe:recipe,candidates:candidates,trigger:trigger};
  offeringMatch.value='';
  renderOffering();
  offeringDialog.classList.add('show');syncGameDialog();offeringMatch.focus({preventScroll:true});
}
function closeOffering(){
  var trigger=offeringDraft?.trigger;
  offeringDraft=null;offeringDialog.classList.remove('show');syncGameDialog();
  if(trigger&&!activeDialog())trigger.focus({preventScroll:true});
}
function consumeOfferingTile({r,c}){
  removeFromScene(board[r][c].mesh);board[r][c]=null;
}
function confirmOffering(){
  if(!offeringDraft||!canPlay())return;
  var {source,tier,recipe,candidates}=offeringDraft,match=candidates[Number(offeringMatch.value)];
  if(!match||board[source.r][source.c]?.tier!==tier||board[match.r][match.c]?.tier!==tier){closeOffering();return;}
  var success=TD.craftOffering(recipe,Math.random);
  clearSelRing();selected=null;
  consumeOfferingTile(source);
  if(success){consumeOfferingTile(match);preparedOffering=tier;}
  closeOffering();renderOffering();persistRaid();drawBattle();
  if(success)playSound('merge');
  showToast(success?'offeringReady':'offeringFailed');
}
function deliverOffering(){
  if(!preparedOffering||!canPlay()||mergeInProgress||armedTool)return;
  var wait=offeringWait();
  if(wait){showToast('offerWait',wait);return;}
  var meets=offerRequest&&preparedOffering>=offerRequest.tier;
  if(mode!=='blitz'&&!meets&&hero.hp===10&&hero.energy===100){showToast('offerFull');return;}
  var recipe=offeringRecipeFor(preparedOffering),tier=preparedOffering,previous=hero.hp;
  if(meets){offerRequest=null;showToast('offerRequestMet');}
  preparedOffering=0;offerRemaining=OFFER_COOLDOWN_MS;
  hero.hp=Math.min(10,hero.hp+recipe.hp);hero.energy=Math.min(100,hero.energy+recipe.energy);
  if(mode==='blitz')run.score+=recipe.coins*10;
  if(!reducedMotion.matches){
    flyTo(centerOf(offeringButton),centerOf(heroButton),0,tier);
    ClassicArt.effect('collect',raidBursts,centerOf(heroButton),120,670,animateCombatEffect);
  }
  showToast('offerReward',hero.hp-previous,hero.energy);
  playSound('serve');renderOffering();persistRaid();drawBattle();
}
offeringButton.addEventListener('click',function(){
  if(preparedOffering)deliverOffering();
  else openOffering(offeringButton);
});
document.getElementById('offering-cancel').addEventListener('click',closeOffering);
document.getElementById('offering-confirm').addEventListener('click',confirmOffering);
function pumpkinShock(){
  if(!canPlay()||hero.energy!==100||!activeEnemies().length)return;
  hero.energy=0;
  var state=syncClassicCombat();
  var targets=new Set(activeEnemies());
  targets.forEach(function(imp){
    if(!reducedMotion.matches)spawnParticles(imp.x,.36,imp.z,0xffcc60,7,'star_04');
    state.combat.slows(imp,.5,3000);shockResolving=true;state.combat.hit(imp,60);shockResolving=false;
  });
  var moving=raidImps.filter(e=>!e.queued&&e.hp);
  TD.raidKnockback(battleMap,moving,e=>targets.has(e)?1:0,-battleMap.leadIn);
  moving.forEach(worldPosition);
  if(!reducedMotion.matches)raidBurst(centerOf(heroButton),true);
  showToast('shockCast');playSound('merge');shakeRaid(true);persistRaid();drawBattle();
}
heroButton.addEventListener('click',function(){
  if(hero.energy===100&&activeEnemies().length)pumpkinShock();
  else if(preparedOffering)deliverOffering();
  else if(selected)openOffering(heroButton);
  else if(hero.energy===100)showToast('shockWait');
  else{var wait=offeringWait();showToast(wait?'offerWait':'heroOffer',wait);}
});
recycleButton.addEventListener('click',disposeTower);
earlyButton.addEventListener('click',function(){
  if(!canPlay()||mode!=='endless'||!endlessWaveCleared||raid||raidWarning)return;
  raidNextAt=battleTime+5;startWarning();updateRaidHud();
});
document.getElementById('reset-progress').addEventListener('click',function(){
  if(!window.confirm(text('resetProgressConfirm')))return;
  progressReset=true;
  try{localStorage.removeItem(SAVE_KEY);localStorage.removeItem(LEGACY_SAVE_KEY);}catch(e){}
  location.reload();
});
document.getElementById('raid-shake').addEventListener('change',function(){
  raidShake=this.checked;
  if(!raidShake)raidShakeMotion?.cancel();
  persistGame();
});

// ═══════════════════════════════════════════════════════════
//  CANVAS POINTER — orbit + game click
// ═══════════════════════════════════════════════════════════
var pointerItem        = null;
var canvasPointerId    = null;
var pointerDownCoords  = {x:0,y:0};

function canvasNDC(e){
  var rect=renderer.domElement.getBoundingClientRect();
  return {x:((e.clientX-rect.left)/rect.width)*2-1,y:-((e.clientY-rect.top)/rect.height)*2+1};
}

function itemUnderPointer(){
  var iHits=raycaster.intersectObjects(itemGroup.children.map(function(mesh){return mesh.userData.hit;}),false);
  for(var i=0;i<iHits.length;i++){
    var obj=iHits[i].object;
    while(obj&&obj.userData.r===undefined)obj=obj.parent;
    if(obj){
      var r=obj.userData.r,c=obj.userData.c;
      if(board[r][c]&&board[r][c].mesh===obj)return {r:r,c:c,distance:iHits[i].distance};
    }
  }
  return null;
}
var tapBox=new THREE.Box3(),tapCenter=new THREE.Vector3(),pressedSite=null;
function siteCenter(site){return screenPoint(tapBox.setFromObject(site.hit).getCenter(tapCenter));}
function tapRadius(){
  var a=screenPoint(plotPos(battleMap.build[0])),b=screenPoint(plotPos(battleMap.build[0]).add(new THREE.Vector3(CELL,0,0)));
  return Math.max(22,Math.hypot(a.x-b.x,a.y-b.y)*.45);
}
// Nearest moving resident or raider whose body centre is within ~0.45 cell of the pointer on screen.
function siteNearPointer(e){
  var best=null,gap=tapRadius();
  for(var site of sceneTargets()){
    if(!site.hit||site.structure||!targetAvailable(site))continue;
    var c=siteCenter(site),d=Math.hypot(e.clientX-c.x,e.clientY-c.y);
    if(d<gap){best=site;gap=d;}
  }
  return best;
}
function targetUnderPointer(e,item,nearPlot){
  // With a piece under the pointer only units (raiders, residents) compete for the tap, by depth: whichever the
  // ray reaches first wins. Scenery standing in front of a piece used to steal taps meant for it.
  var targets=sceneTargets().filter(site=>site.hit&&targetAvailable(site)&&(!item||site.enemy||site.resident));
  // A raider or resident on the ray wins over scenery on the same ray (scenery tap boxes are wider than the
  // thin lampposts and trees they stand for, so they used to swallow taps on a unit drawn beside them).
  var hits=raycaster.intersectObjects(targets.map(site=>site.hit),false);
  var hit=hits.find(h=>!h.object.userData.site.structure)||hits[0];
  if(hit&&hit.distance<(item?.distance??Infinity))return hit.object.userData.site;
  if(e.pointerType!=='touch'||item||nearPlot)return null;
  // Keep small world models tappable without intercepting drags or pinch gestures.
  var nearest=null,distance=22;
  for(var site of targets){
    if(site.button.hidden)continue;
    var box=site.button.getBoundingClientRect();
    var offset=Math.hypot(e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2);
    if(offset<distance){nearest=site;distance=offset;}
  }
  return nearest;
}

// A raider or resident the ray actually passes through (not scenery, not a nearby guess).
function unitOnRay(){
  var units=sceneTargets().filter(site=>site.hit&&!site.structure&&targetAvailable(site));
  return raycaster.intersectObjects(units.map(site=>site.hit),false)[0]?.object.userData.site||null;
}
function pointRay(e){
  var ndc=canvasNDC(e);ndcPointer.set(ndc.x,ndc.y);
  raycaster.setFromCamera(ndcPointer,camera);
}

function setHover(target){
  var mesh=target&&board[target.r][target.c].mesh;
  if(mesh===hoveredItem)return;
  hoveredItem=mesh;
  renderer.domElement.classList.toggle('item-hover',!!mesh);
}

function onCanvasPointerDown(e){
  if(!canPlay()||mergeInProgress||(e.button!==0&&e.button!==2))return;
  e.preventDefault();
  startMusic();
  if(e.pointerType==='touch'&&touchPoints.size<2){
    touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});
    renderer.domElement.setPointerCapture(e.pointerId);
    if(touchPoints.size===2){
      pointerItem=null;pinching=true;setHover(null);
      renderer.domElement.classList.add('canvas-grabbing');
      return;
    }
  }
  if(canvasPointerId!==null||pinching)return;
  canvasPointerId=e.pointerId;
  renderer.domElement.setPointerCapture(e.pointerId);
  pointerDownCoords={x:e.clientX,y:e.clientY};
  pointerOrbits=e.button===2||e.shiftKey;
  pointRay(e);pointerItem=pointerOrbits?null:itemUnderPointer();
  if(pointerItem&&!armedTool&&targetUnderPointer(e,pointerItem))pointerItem=null;
  // Residents and raiders keep walking between press and release; remember what was under the finger.
  pressedSite=pointerItem||pointerOrbits?null:targetUnderPointer(e,null,false)||siteNearPointer(e);
  orbitDragging=pointerOrbits;
  orbitLastX=e.clientX; orbitLastY=e.clientY;
}

function onCanvasPointerMove(e){
  var finger=touchPoints.get(e.pointerId);
  if(pinching){
    if(finger&&touchPoints.size===2){
      var other=Array.from(touchPoints.values()).find(function(point){return point!==finger;});
      var dx=e.clientX-finger.x,dy=e.clientY-finger.y;
      var before=Math.hypot(finger.x-other.x,finger.y-other.y);
      var after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
      if(before>8&&after>8)zoomCamera(before/after);
      panCamera(dx/2,dy/2);
      finger.x=e.clientX;finger.y=e.clientY;
    }
    return;
  }
  if(finger){finger.x=e.clientX;finger.y=e.clientY;}
  if(canvasPointerId===null){
    if(e.pointerType==='mouse'){pointRay(e);setHover(itemUnderPointer());}
    return;
  }
  if(e.pointerId!==canvasPointerId)return;
  if(Math.hypot(e.clientX-pointerDownCoords.x,e.clientY-pointerDownCoords.y)>8)
    renderer.domElement.classList.add('canvas-grabbing');
  if(pointerItem){
    if(!armedTool&&Math.hypot(e.clientX-pointerDownCoords.x,e.clientY-pointerDownCoords.y)>8&&
      (selected?.r!==pointerItem.r||selected?.c!==pointerItem.c)){
      focusTarget=null;selected=pointerItem;showSelRing(selected.r,selected.c);
    }
    return;
  }
  if(!orbitDragging&&Math.hypot(e.clientX-orbitLastX,e.clientY-orbitLastY)<8)return;
  orbitDragging=true;
  var dx=e.clientX-orbitLastX, dy=e.clientY-orbitLastY;
  orbitLastX=e.clientX; orbitLastY=e.clientY;
  if(pointerOrbits){
    camTargetPhi-=dx*.008;
    camTargetTheta=THREE.MathUtils.clamp(camTargetTheta-dy*.008,.15,1.4);
  }else panCamera(dx,dy);
}

function onCanvasPointerUp(e){
  touchPoints.delete(e.pointerId);
  if(pinching){
    if(!touchPoints.size)cancelCanvasPointer();
    return;
  }
  if(e.pointerId!==canvasPointerId)return;
  var source=pointerItem,wasOrbiting=orbitDragging;
  cancelCanvasPointer();
  if(!canPlay()||mergeInProgress||wasOrbiting)return;
  var moved=Math.hypot(e.clientX-pointerDownCoords.x,e.clientY-pointerDownCoords.y);
  pointRay(e);
  var target=itemUnderPointer();
  if(e.pointerType==='mouse')setHover(target);
  if(armedTool){
    if(moved<=8){
      var tile=target||raycaster.intersectObjects(tileMeshes,false)[0]?.object.userData;
      if(tile)useTargetTool(tile.r,tile.c);
    }
    return;
  }
  if(moved>8){
    if(!source||!board[source.r][source.c])return;
    var drop=document.elementFromPoint(e.clientX,e.clientY);
    var ghost=drop&&drop.closest('.ghost-card:not(.ghost-waiting)');
    if(ghost||drop?.closest('#shopkeeper,#td-recycle')){
      selected=source;
      if(ghost)serveGhost(Number(ghost.id.split('-')[1]));
      else if(drop.closest('#shopkeeper'))openOffering(heroButton);
      else disposeTower();
    }else if(target&&(source.r!==target.r||source.c!==target.c)){
      doMerge(source.r,source.c,target.r,target.c);
    }
    return;
  }
  // The unit pressed on (residents and raiders keep walking) is a candidate, not an override: an empty
  // plot still wins when the tap is nearer the plot's centre than the unit's body.
  var latched=pressedSite;pressedSite=null;
  if(target||!latched||!targetAvailable(latched))latched=null;
  else{var lc=siteCenter(latched);if(Math.hypot(e.clientX-lc.x,e.clientY-lc.y)>=tapRadius())latched=null;}
  var tile=raycaster.intersectObjects(tileMeshes,false)[0]?.object.userData;
  var cell=tile&&plotIndex(tile.r,tile.c);
  // A tap whose ground point is an empty, open plot builds there, unless a piece is under the pointer
  // (the ray through a piece's top can land on the empty plot behind it) or the tap is closer to the
  // centre of a resident, structure or raider it also hits than to the plot's centre. Without this,
  // tall scenery standing near a plot swallowed taps, and a stale selection only got cleared.
  if(tile&&!target&&buildable(cell)&&!board[tile.r][tile.c]){
    // A unit the ray passes through is the first candidate; it still has to be nearer the tap than the plot centre.
    var site=unitOnRay()||targetUnderPointer(e,null,false)||latched,plotAt=screenPoint(plotPos(cell));
    var plotGap=Math.hypot(e.clientX-plotAt.x,e.clientY-plotAt.y);
    if(site){
      var body=siteCenter(site);
      if(Math.hypot(e.clientX-body.x,e.clientY-body.y)<plotGap){chooseTarget(site);return;}
    }
    if(selected||focusTarget)clearSelection();
    onTileClick(tile.r,tile.c);return;
  }
  if(latched){chooseTarget(latched);return;}
  if(tile&&!target&&plotLocked(cell)){onTileClick(tile.r,tile.c);return;}
  var at=tile&&buildable(cell)&&screenPoint(plotPos(cell));
  var entity=targetUnderPointer(e,target,at&&Math.hypot(e.clientX-at.x,e.clientY-at.y)<9);
  if(entity){chooseTarget(entity);return;}
  if(target){onItemClick(target.r,target.c);return;}
  if(tile&&board[tile.r][tile.c]){
    onTileClick(tile.r,tile.c);
  }else if(selected||focusTarget){
    clearSelection();drawBattle();
  }else if(tile)onTileClick(tile.r,tile.c);
}

function cancelCanvasPointer(){
  canvasPointerId=null;pointerItem=null;orbitDragging=false;pinching=false;touchPoints.clear();
  renderer.domElement.classList.remove('canvas-grabbing');
  setHover(null);
}

function onCanvasWheel(e){
  e.preventDefault();
  if(mapTransition)return;
  var pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?renderer.domElement.clientHeight:1);
  zoomCamera(Math.exp(THREE.MathUtils.clamp(pixels,-240,240)*.0016));
}

function boundCameraPan(){
  var x=battleMap.width*.44,z=battleMap.height*.44;
  camTargetX=THREE.MathUtils.clamp(camTargetX,-x,x);
  camTargetZ=THREE.MathUtils.clamp(camTargetZ,-z,z);
}
function zoomCamera(factor){
  var fit=defaultCameraRadius();
  camTargetRadius=THREE.MathUtils.clamp(camTargetRadius*factor,fit*.54,fit*1.22);
}
function panCamera(dx,dy){
  var unit=2*camTargetRadius*Math.tan(camera.fov*Math.PI/360)/renderer.domElement.clientHeight;
  var side=-dx*unit,depth=-dy*unit/Math.max(.42,Math.cos(camTheta));
  camTargetX+=side*Math.cos(camPhi)+depth*Math.sin(camPhi);
  camTargetZ+=depth*Math.cos(camPhi)-side*Math.sin(camPhi);
  boundCameraPan();
}

function onItemClick(r,c){
  var cell=board[r][c];if(!cell)return;
  focusTarget=null;
  if(!selected){selected={r:r,c:c};showSelRing(r,c);bounceScale(cell.mesh,1.15,0.18);return;}
  if(selected.r===r&&selected.c===c){selected=null;clearSelRing();return;}
  var sel=board[selected.r][selected.c];
  if(sel&&HauntedShop.mergeTier(sel.tier,cell.tier)!==null){doMerge(selected.r,selected.c,r,c);}
  else{selected={r:r,c:c};showSelRing(r,c);bounceScale(cell.mesh,1.12,0.18);}
}
function onTileClick(r,c){
  var index=plotIndex(r,c);
  if(battleMap.pathIndex.has(index)){showToast('roadBlocked');return;}
  if(blockedPlots.has(index)){showToast('plotDisrupted');return;}
  if(plotLocked(index)){unlockCell(index);return;}
  if(!buildable(index))return;
  if(board[r][c]){onItemClick(r,c);return;}
  clearSelRing();selected=null;buyItem(index);
}

// ═══════════════════════════════════════════════════════════
//  RESET VIEW BUTTON
// ═══════════════════════════════════════════════════════════
function resetCamera(){
  camTargetTheta=CAM_THETA;camTargetPhi=0;camTargetRadius=defaultCameraRadius();
  camTargetX=camTargetZ=0;
}

function defaultCameraRadius(){
  var depth=battleMap.height*CELL/2,width=battleMap.width*CELL/2;
  var frustum=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  var house=entranceProp(),entry=plotPos(battleMap.path[0]),axis=house.clone().sub(entry).normalize();
  var outerWidth=Math.max(width,Math.abs(house.x)+.9*Math.abs(axis.x)+.84*Math.abs(axis.z));
  var outerDepth=Math.max(depth,Math.abs(house.z)+.9*Math.abs(axis.z)+.84*Math.abs(axis.x));
  for(var node of TD.residentRoutes(battleMap)){
    var pos=cellPos(node.r,node.c);
    outerWidth=Math.max(outerWidth,Math.abs(pos.x)+.32);
    outerDepth=Math.max(outerDepth,Math.abs(pos.z)+.32);
  }
  return (outerDepth-.4)*Math.sin(CAM_THETA)+Math.max(outerDepth*Math.cos(CAM_THETA)/(frustum*.88),
    outerWidth/(frustum*camera.aspect*.94));
}

// ═══════════════════════════════════════════════════════════
//  PLACE FROM TRAY
// ═══════════════════════════════════════════════════════════
function flashTile(r,c){
  var cell=plotIndex(r,c),pad=tilesByPlot.get(cell).userData.pad;
  var orig=new THREE.Color(plotColor(cell));
  var flash=new THREE.Color(0xff8c1a);
  addTween({duration:0.35,ease:'linear',update:function(t){pad.material.color.lerpColors(flash,orig,t);}});
}

// ═══════════════════════════════════════════════════════════
//  MERGE
// ═══════════════════════════════════════════════════════════
function doMerge(r1,c1,r2,c2){
  var a=board[r1][c1],b=board[r2][c2];
  if(!a||!b)return;
  var baseTier=HauntedShop.mergeTier(a.tier,b.tier);
  if(baseTier===null)return;
  if(baseTier>=8){showToast('maxTier');clearSelRing();selected=null;return;}
  mergeInProgress=true;
  document.getElementById('btn-modes').disabled=true;
  var newTier=baseTier+1,earned=ITEMS[baseTier-1].mergeCoins,started=combatNow;
  var funding={paid:a.paid+b.paid,local:a.local+b.local};
  clearSelRing();selected=null;
  var m1=a.mesh,m2=b.mesh,p1=m1.position.clone(),p2=m2.position.clone();
  board[r1][c1]=null;board[r2][c2]=null;
  classicCombat?.combat.prune();
  addTween({duration:0.26,ease:'linear',
    update:function(t){
      if(reducedMotion.matches)return;
      m1.position.lerpVectors(p1,p2,t);
      m1.position.y+=Math.sin(t*Math.PI)*.24;
      m1.scale.setScalar(1-t*.3);m2.scale.setScalar(1-t*.17);
      drawItemGround(m1,lerp(plotFloor(plotIndex(r1,c1)),plotFloor(plotIndex(r2,c2)),t));
      drawItemGround(m2,plotFloor(plotIndex(r2,c2)));
    },
    onDone:function(){
      removeFromScene(m1);removeFromScene(m2);
      var nm=placeItemMesh(r2,c2,newTier,false,funding);
      board[r2][c2].ready=Math.max(a.ready,b.ready);
      bounceScale(nm,1.55,0.48);
      spawnParticles(p2.x,p2.y+.26,p2.z,0xffaf48,22);
      if(!reducedMotion.matches)ClassicArt.effect('collect',raidBursts,
        screenPoint(p2.clone().add(new THREE.Vector3(0,.25,0))),112,540,animateCombatEffect);
      playSound('merge');
      mergeInProgress=false;
      var award=mode==='blitz'?blitzMerge(run,earned,started):0;
      if(award)showFloatLabel3D('+'+award,p2);
      showToast(a.tier===0||b.tier===0?'rainbowMerged':mode==='blitz'?'blitzMerged':'merged',baseTier,newTier,award,mode==='blitz');
      saveGame();
      document.getElementById('btn-modes').disabled=false;
      if(run?.level)checkLevel();
    }
  });
}

// ═══════════════════════════════════════════════════════════
//  IDLE ANIMATIONS
// ═══════════════════════════════════════════════════════════
function tickIdle(dt,elapsed=dt){
  idleT+=elapsed;
  var thrown=new Set((classicCombat?.combat.effects||[]).filter(shot=>shot.kind==='head').map(shot=>shot.source));
  var wind=classicCombat&&TrialEffects.windHeadings(classicCombat.combat,classicCombat.time);
  itemGroup.children.forEach(function(mesh){
    var d=mesh.userData,cell=board[d.r][d.c];
    if(!cell||cell.mesh!==mesh)return;
    var motion=!reducedMotion.matches;
    d.hover=lerp(d.hover,motion&&mesh===hoveredItem?1.14:1,Math.min(1,dt*14));
    var width=(motion?d.stretch:1)*d.hover;
    mesh.scale.set(width,(2-(motion?d.stretch:1))*d.hover,width);
    mesh.position.y=BOARD_Y+(motion?d.drop+d.pop:0);
    if(d.tier){
      var delta=d.yaw-d.heading.rotation.y;
      d.heading.rotation.y=wind?.get(cell)??(motion?
        d.heading.rotation.y+Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*14):d.yaw);
      ShopVisuals.pose(d.visual,d.tier,idleT+(d.r*7+d.c)*.19,idleT,motion);
      if(d.tier===7)d.visual.userData.parts.skull.visible=!motion||!thrown.has(cell);
    }
    drawItemGround(mesh,plotFloor(plotIndex(d.r,d.c)));
  });
  if(!reducedMotion.matches){
    if(selRing)selRing.scale.setScalar(1+Math.sin(idleT*4)*.023);
  }
}

// ═══════════════════════════════════════════════════════════
//  RENDER LOOP
// ═══════════════════════════════════════════════════════════
function stepCombat(wallMs){
  if(defeatedShopkeeper||run?.done||mapTransition||document.hidden||!combatUnpaused())return;
  // Resolve the same simulation ticks at every speed, painting only once per frame.
  combatRemainder+=wallMs*battleSpeed;
  for(var steps=0;steps<24&&combatRemainder+1e-7>=COMBAT_STEP;steps++){
    combatRemainder-=COMBAT_STEP;
    var before=combatNow;
    combatNow+=COMBAT_STEP;
    offerRemaining=Math.max(0,offerRemaining-COMBAT_STEP);
    tickOfferRequest(COMBAT_STEP/battleSpeed);
    var dt=COMBAT_STEP/1000,active=animQueue;animQueue=[];
    active.forEach(function(tw){if(!tw.update(dt))animQueue.push(tw);});
    idleT+=dt;
    tickGuests(dt);
    var deadline=run&&combatNow+1e-7>=run.deadline;
    if(!deadline||before+1e-7<run.deadline)tickRaid(dt,combatNow,false,deadline);
    if(deadline&&!run.done)tickChallenge(run.deadline);
    if(defeatedShopkeeper||run?.done||mapTransition)break;
  }
}
document.addEventListener('visibilitychange',function(){lastTime=performance.now();});
function animate(now){
  requestAnimationFrame(animate);
  var elapsed=Math.max(0,now-lastTime);lastTime=now;
  if(!mode)return;
  var revealing=!!mapTransition;
  if(revealing)tickMapTransition(now);

  // Smooth orbit
  camTheta  +=(camTargetTheta  -camTheta  )*0.08;
  camPhi    +=(camTargetPhi    -camPhi    )*0.08;
  camRadius +=(camTargetRadius -camRadius )*0.08;
  camX+=(camTargetX-camX)*.13;camZ+=(camTargetZ-camZ)*.13;
  setCameraFromSpherical();

  var beforeIdle=idleT;
  if(!revealing)stepCombat(elapsed);
  if(!defeatedShopkeeper&&!run?.done){
    drawGuests();
    if(run)tickChallenge(combatNow);
    if(!run?.done)updateRaidHud(finalRush((run?.deadline??Infinity)-combatNow));
  }
  tickIdle(idleT-beforeIdle,0);
  drawBattle(Math.min(1,combatRemainder/COMBAT_STEP));
  renderer.render(scene,camera);
}

// ═══════════════════════════════════════════════════════════
//  UI HELPERS
// ═══════════════════════════════════════════════════════════
function updateCoinsUI(){
  var balance=mode?workshop.balance:coins;
  document.getElementById('coin-count').textContent=balance;
  var label=text(mode?'workshopBalance':'walletBalance',balance);
  setCopy(document.getElementById('coin-kind'),mode?'workshopTitle':'walletTitle');
  coinsDisplay.setAttribute('aria-label',label);
  coinsDisplay.title=label;
  updateWorkshopControls();
  if(shopOverlay.classList.contains('show'))renderMetaShop();
}
var coinsDisplay=document.getElementById('coins-display');
var workshopOverlay=document.getElementById('workshop-overlay'),workshopBuy=document.getElementById('btn-buy-item');
function updateWorkshopControls(){
  if(!mode||!workshop)return;
  var tier=trayQueue[0]||1;
  workshopBuy.textContent=text('workshopBuy',WORKSHOP_PRICE);
  workshopBuy.title=text('workshopBuyDetail',itemName(tier),WORKSHOP_PRICE);
  workshopBuy.setAttribute('aria-label',workshopBuy.title);
  workshopBuy.disabled=defeatedShopkeeper||!!run?.done||run?.moves===0||workshop.balance<WORKSHOP_PRICE;
}
function renderWorkshop(){
  updateText('workshop-balance',text('workshopBalance',workshop.balance));
  document.getElementById('workshop-entries').replaceChildren(...workshop.entries.slice().reverse().map(function(entry){
    var row=document.createElement('li'),reason=document.createElement('span'),value=document.createElement('strong');
    reason.textContent=text(entry.kind);
    value.textContent=(entry.delta>0?'+':'')+entry.delta;
    row.append(reason,value);return row;
  }));
}
function hideWorkshop(restoreFocus=true){
  if(!workshopOverlay.classList.contains('show'))return;
  workshopOverlay.classList.remove('show');syncGameDialog();
  if(restoreFocus&&!activeDialog())coinsDisplay.focus({preventScroll:true});
}
coinsDisplay.addEventListener('click',function(){
  if(!mode){openMetaShop();return;}
  renderWorkshop();workshopOverlay.classList.add('show');syncGameDialog();
});
document.getElementById('workshop-close').addEventListener('click',()=>hideWorkshop());
workshopBuy.addEventListener('click',()=>buyItem());
function showToast(key,...args){
  var container=document.getElementById('toast-container');
  while(container.children.length>=3)container.removeChild(container.lastChild);
  var el=document.createElement('div');el.className='toast';setCopy(el,key,...args);
  container.prepend(el);setTimeout(function(){el.remove();},2600);
}
function showFloatLabel3D(text,worldPos){
  var p=screenPoint(worldPos);
  var el=document.createElement('div');el.className='float-label';el.textContent=text;
  el.style.left=p.x+'px';el.style.top=p.y+'px';
  document.body.appendChild(el);setTimeout(function(){el.remove();},1300);
}
function showModal(key){
  setCopy(document.getElementById('modal-body'),key);
  document.getElementById('overlay').classList.add('show');
  syncGameDialog();
}
function hideModal(){
  document.getElementById('overlay').classList.remove('show');syncGameDialog();
}

var languageControl=document.getElementById('language-switch');
var gameDialogs=['decree-overlay','overlay','challenge-overlay','shop-overlay','offering-overlay','workshop-overlay'].map(function(id){return document.getElementById(id);});
function activeDialog(){return gameDialogs.find(function(el){return el.classList.contains('show');});}
function syncGameDialog(){
  var current=activeDialog();
  document.getElementById('app').inert=!!current;
  gameDialogs.forEach(function(el){el.inert=el!==current;});
  var host=current||document.getElementById('language-home');
  if(languageControl.parentElement!==host)host.appendChild(languageControl);
  if(current&&!current.contains(document.activeElement)){
    current.querySelector('button').focus({preventScroll:true});
  }
}
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){
    if(activeDialog()===shopOverlay){e.preventDefault();closeMetaShop();}
    else if(activeDialog()===offeringDialog){e.preventDefault();closeOffering();}
    else if(activeDialog()===workshopOverlay){e.preventDefault();hideWorkshop();}
    else if(!activeDialog()&&armedTool){e.preventDefault();armTool(null);}
    else if(!activeDialog()){
      var settings=document.getElementById('game-settings');
      if(settings.open){e.preventDefault();settings.open=false;settings.querySelector('summary').focus();}
      else if(selected||focusTarget){e.preventDefault();clearSelection();drawBattle();renderer.domElement.focus({preventScroll:true});}
    }
    return;
  }
  if(e.key!=='Tab')return;
  var dialog=activeDialog();
  if(!dialog)return;
  var buttons=Array.from(dialog.querySelectorAll('button:not(:disabled),select:not(:disabled),[tabindex="0"]')).filter(function(button){
    return button.tabIndex>=0&&!button.closest('[hidden]');
  });
  var first=buttons[0],last=buttons[buttons.length-1];
  if((e.shiftKey&&document.activeElement===first)||(!e.shiftKey&&document.activeElement===last)){
    e.preventDefault();(e.shiftKey?last:first).focus({preventScroll:true});
  }
});
languageControl.addEventListener('click',function(){
  language=language==='en'?'zh':'en';
  try{localStorage.setItem(LANGUAGE_KEY,language);}catch(e){}
  applyPageCopy();
  updateCoinsUI();
  if(workshopOverlay.classList.contains('show'))renderWorkshop();
  renderTools();renderOffering();renderBattleSpeed();
  updateDecreeCopy();
  if(mode==='endless')renderShopUI();
  renderModeStatus();
  updateLevelLabels();
  if(run)renderChallengeHud(combatNow);
  document.querySelectorAll('img[data-piece-icon][alt]:not([alt=""])').forEach(function(img){
    img.alt=itemName(Number(img.dataset.pieceIcon));
  });
  ghosts.forEach(function(ghost,i){updateGhostCopy(document.getElementById('ghost-'+i),ghost);});
  if(mode){drawBattle();if(!defeatedShopkeeper&&!run?.done)updateRaidHud();}
});

function loadShopTexture(url, isColor){
  var tex=textureLoader.load(url);
  if(isColor)tex.encoding=THREE.sRGBEncoding;
  return tex;
}

function initShopAssets(){
  var data=window.SHOP_ASSETS;
  textureLoader=new THREE.TextureLoader();
  Object.keys(data.particles).forEach(function(name){particleMaps[name]=loadShopTexture(data.particles[name],true);});
  particleMaps.pixelHit=PixelArt.spark();
  var bytes=atob(data.sky.rgba16le), halves=new Uint16Array(bytes.length/2);
  for(var j=0;j<halves.length;j++)halves[j]=bytes.charCodeAt(j*2)|(bytes.charCodeAt(j*2+1)<<8);
  var hdr=new THREE.DataTexture(halves,data.sky.width,data.sky.height,THREE.RGBAFormat,THREE.HalfFloatType);
  hdr.mapping=THREE.EquirectangularReflectionMapping;hdr.flipY=true;hdr.needsUpdate=true;
  hdr.minFilter=hdr.magFilter=THREE.LinearFilter;
  scene.environment=hdr;
}

function rebuildTiles(){
  tileMeshes.forEach(function(tile){
    tile.removeFromParent();
    tile.children.forEach(function(child){child.material.dispose();});
  });
  tileMeshes=[];tilesByPlot.clear();
  battleMap.cells.forEach(function(cell){
    var r=rowOf(cell),c=colOf(cell);
    // Keep the full logical hit target even though only a round plinth is drawn.
    var tile=new THREE.Mesh(tileHitGeo,tileHitMat),pad,edge;
    tile.position.copy(cellPos(r,c));
    if(builtPlot(cell)){
      pad=new THREE.Mesh(padGeo,new THREE.MeshStandardMaterial({roughness:.93,envMapIntensity:.12}));
      pad.rotation.y=cell*2.4;pad.receiveShadow=true;tile.add(pad);
      edge=new THREE.Mesh(padEdgeGeo,new THREE.MeshStandardMaterial({roughness:.98,envMapIntensity:.07}));
      edge.position.y=-.171;edge.rotation.y=cell*1.27;edge.receiveShadow=true;tile.add(edge);
    }
    var mark=new THREE.Mesh(markGeo,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    mark.position.y=-.009;mark.visible=false;tile.add(mark);
    tile.userData={type:'tile',r:r,c:c,pad:pad,edge:edge,mark:mark};
    scene.add(tile);tile.updateMatrixWorld(true);
    tileMeshes.push(tile);tilesByPlot.set(cell,tile);
  });
}

// ═══════════════════════════════════════════════════════════
//  THREE.JS INIT
// ═══════════════════════════════════════════════════════════
function initThree(){
  var wrapper=document.getElementById('canvas-wrapper');
  var W=wrapper.clientWidth||320,H=wrapper.clientHeight||W;
  var rW=W>10?W:320,rH=H>10?H:320;
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'default'});
  renderer.domElement.tabIndex=-1;
  targetHitGeometry=new THREE.BoxGeometry(1,1,1);
  bossAuraGeometry=new THREE.RingGeometry(.49,.56,32);
  bossAuraMaterial=new THREE.MeshBasicMaterial({color:0xc47bff,transparent:true,opacity:.48,depthWrite:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  renderer.setSize(rW,rH,false);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x13121a,0);
  wrapper.appendChild(renderer.domElement);
  scene=new THREE.Scene();
  // Selected-target ring: a bright band on a dark outline so it reads on grass, road and small phone screens.
  focusRing=new THREE.Group();
  var ringEdge=new THREE.Mesh(new THREE.RingGeometry(.38,.60,40),
    new THREE.MeshBasicMaterial({color:0x1a0f1c,transparent:true,opacity:.62,depthWrite:false}));
  var ringBand=new THREE.Mesh(new THREE.RingGeometry(.42,.55,40),
    new THREE.MeshBasicMaterial({color:0xffd27a,depthWrite:false}));
  ringBand.position.z=.002;focusRing.add(ringEdge,ringBand);
  focusRing.rotation.x=-Math.PI/2;focusRing.visible=false;scene.add(focusRing);
  camera=new THREE.PerspectiveCamera(52,rW/(rH||rW),0.1,100); // wider FOV = less tall
  camRadius=camTargetRadius=defaultCameraRadius();
  setCameraFromSpherical();
  initShopAssets();
  scene.add(new THREE.HemisphereLight(0xffe5ce,0x514652,.66));
  var key=new THREE.DirectionalLight(0xffedcd,1.6);
  key.position.set(5,10,6);BattleScenery.sunShadows(key);
  scene.add(key);
  var pt=new THREE.PointLight(0xff995c,.94,15);pt.position.set(-3,2,2);scene.add(pt);
  var rim=new THREE.DirectionalLight(0x9c9bdf,.7);rim.name='boardRim';rim.position.set(-4,2,-5);scene.add(rim);
  tileHitGeo=new THREE.PlaneGeometry(CELL,CELL);tileHitGeo.rotateX(-Math.PI/2);
  tileHitMat=new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide});
  padGeo=new THREE.LatheGeometry([
    new THREE.Vector2(0,-.066),new THREE.Vector2(.38,-.066),new THREE.Vector2(.36,.031),
    new THREE.Vector2(.303,.06),new THREE.Vector2(0,.06)
  ],12);
  padEdgeGeo=new THREE.IcosahedronGeometry(1,1);padEdgeGeo.scale(.44,.07,.43);
  markGeo=new THREE.PlaneGeometry(.94,.94);markGeo.rotateX(-Math.PI/2);
  itemGroup=new THREE.Group();scene.add(itemGroup);
  itemHitGeometry=new THREE.BoxGeometry(.8,1,.77);
  itemHitMaterial=new THREE.MeshBasicMaterial({visible:false});
  raycaster=new THREE.Raycaster();ndcPointer=new THREE.Vector2();

  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown,{passive:false});
  renderer.domElement.addEventListener('pointermove', onCanvasPointerMove,{passive:true});
  renderer.domElement.addEventListener('pointerup',   onCanvasPointerUp,  {passive:true});
  renderer.domElement.addEventListener('pointercancel',cancelCanvasPointer);
  renderer.domElement.addEventListener('pointerleave',function(){if(canvasPointerId===null)setHover(null);});
  renderer.domElement.addEventListener('wheel',       onCanvasWheel,      {passive:false});
  renderer.domElement.addEventListener('contextmenu',function(e){if(mode)e.preventDefault();});

  new ResizeObserver(resizeBoard).observe(wrapper);
  var home=document.getElementById('home-scenery');
  drawHome=BattleScenery.home(renderer,home);
  new ResizeObserver(function(){if(!mode&&home.contains(renderer.domElement))drawHome();}).observe(home);

  document.getElementById('btn-reset-view').addEventListener('click',resetCamera);
  document.getElementById('btn-zoom-in').addEventListener('click',function(){zoomCamera(.82);});
  document.getElementById('btn-zoom-out').addEventListener('click',function(){zoomCamera(1/.82);});
  document.getElementById('camera-controls').addEventListener('keydown',function(e){
    var dir={ArrowLeft:[-40,0],ArrowRight:[40,0],ArrowUp:[0,-40],ArrowDown:[0,40]}[e.key];
    if(dir){e.preventDefault();panCamera(dir[0],dir[1]);}
  });
  document.getElementById('dismiss-rotate').addEventListener('click',function(){
    document.getElementById('rotate-hint').hidden=true;
    document.getElementById('btn-reset-view').focus({preventScroll:true});
  });
}

// ═══════════════════════════════════════════════════════════
//  MODE FLOW
// ═══════════════════════════════════════════════════════════
Object.assign(GAME_COPY.en,{
  chooseMode:'Choose a mode', backModes:'Back to modes', resultMenu:'Back to menu', endlessMode:'Endless', continueMode:'Continue',
  craftOffering:'Craft an offering',offeringMatch:'Matching piece',offeringCancel:'Cancel',offeringCraft:'Craft',
  offeringPlot:(r,c)=>`Row ${r}, column ${c}`,
  offeringOdds:(tier,chance,hp,energy)=>`2 × ${itemName(tier)} · ${chance}% chance. Success: one offering for +${hp} HP and +${energy}% charge. Failure: lose one piece.`,
  offeringPick:'Select a Tier 2 or higher piece to craft an offering.',
  offeringPair:'You need another piece of the same tier.',
  offeringReady:'Offering ready for the shopkeeper.',
  offeringFailed:'The offering failed. One piece was lost; the matching piece is safe.',
  offeringDeliver:'Give the offering to the shopkeeper',
  offeringDeliverNamed:name=>`Give the ${name} offering to the shopkeeper`,
  offeringBlitzReward:(points,hp,charge)=>`Offering accepted. +${points} points · +${hp} HP · ${charge}% charge`,
  homeKicker:'The midnight shift',newRun:'New run',endlessTier:n=>`Best: Tier ${n}`,
  cameraControls:'Camera controls',zoomIn:'Zoom in',zoomOut:'Zoom out',
  rotateHint:'Turn your phone for a wider battlefield',dismissRotate:'Dismiss rotation tip',
  endlessDesc:'Merge, fill orders, and grow your shop.', levelsMode:'Levels',
  levelsDesc:'Clear 20 levels and earn up to 3 stars each.', blitzMode:'Blitz 90s',
  blitzDesc:'Chain merges and beat your high score.', level:id=>`Level ${id}`,
  levelCount:(n,total)=>`${n}/${total} cleared`, bestScore:n=>`Best: ${n}`,
  levelLocked:id=>`Level ${id} locked`, levelRank:(id,n)=>`Level ${id}: ${n} of 3 stars`,
  mission:'Goals', earnGoal:n=>`Earn ${n} coins`, serveGoal:n=>`Serve ${n} guests`,
  makeGoal:(n,tier)=>`Merge ${n} × ${itemName(tier)}`, progressCount:(n,total)=>`${n}/${total}`,
  movesLeft:n=>`${n} ${n===1?'move':'moves'} left`, timeLeft:'Time left', comboTime:'Combo time left',
  launch:'Start', backLevels:'Level select', retryLevel:'Retry', nextLevel:'Next level',
  levelWon:'Level cleared!', levelLost:'Level failed', allLevels:'All 20 levels cleared!',
  movesOut:'Out of moves, with no merges or orders left to play.', timeOut:'Time’s up. Give it another try!',
  noActions:'No playable moves or orders left.',
  starsEarned:n=>`${n} of 3 stars`, replay:'Play again', blitzTitle:'Blitz',
  starTargets:'Stars by HP at victory', starTarget:n=>n===1?'1 star':`${n} stars`,
  starHud:(two,three)=>`HP at victory: 1★ 1–${two-1} · 2★ ${two}–${three-1} · 3★ ${three}+`,
  victoryHp:n=>`HP remaining: ${n} / 10`,
  score:n=>`Score: ${n}`, combo:(n,s)=>`×${n} combo · ${s}s`, noCombo:'No combo',
  blitzMerged:(from,to,n)=>`2 × ${itemName(from)} → ${itemName(to)}. +${n} points!`,
  blitzDone:'Blitz complete!', newBest:'NEW BEST!'
});
Object.assign(GAME_COPY.zh,{
  chooseMode:'选择模式', backModes:'返回模式选择', resultMenu:'返回菜单', endlessMode:'无尽模式', continueMode:'继续',
  craftOffering:'合制供品',offeringMatch:'配对棋子',offeringCancel:'取消',offeringCraft:'合制',
  offeringPlot:(r,c)=>`第 ${r} 行，第 ${c} 列`,
  offeringOdds:(tier,chance,hp,energy)=>`消耗 2 枚${itemName(tier)}，成功率 ${chance}%。成功后可上供，恢复 ${hp} 点生命、充能 ${energy}%。失败则损失 1 枚棋子。`,
  offeringPick:'先选择一枚 2 阶或更高的棋子。',
  offeringPair:'需要另一枚同阶棋子。',
  offeringReady:'供品已制好，可以交给店主。',
  offeringFailed:'合制失败，损失 1 枚棋子，另一枚已保留。',
  offeringDeliver:'把供品交给店主',offeringDeliverNamed:name=>`把${name}供品交给店主`,
  offeringBlitzReward:(points,hp,charge)=>`上供成功。+${points} 分 · +${hp} 生命 · 能量 ${charge}%`,
  homeKicker:'午夜开门',newRun:'开启新局',endlessTier:n=>`最高纪录：${n} 阶`,
  cameraControls:'视角控制',zoomIn:'放大',zoomOut:'缩小',
  rotateHint:'手机横屏可查看更多战场',dismissRotate:'关闭横屏提示',
  endlessDesc:'合成道具、招待客人，经营你的小店。', levelsMode:'关卡模式',
  levelsDesc:'挑战 20 关，每关最多获得 3 星。', blitzMode:'限时挑战 · 90 秒',
  blitzDesc:'连续合成，刷新你的最高分。', level:id=>`第 ${id} 关`,
  levelCount:(n,total)=>`已通关 ${n}/${total}`, bestScore:n=>`最高分：${n}`,
  levelLocked:id=>`第 ${id} 关未解锁`, levelRank:(id,n)=>`第 ${id} 关：${n}/3 星`,
  mission:'目标', earnGoal:n=>`赚取 ${n} 金币`, serveGoal:n=>`服务 ${n} 位客人`,
  makeGoal:(n,tier)=>`合成 ${n} 个${itemName(tier)}`, progressCount:(n,total)=>`${n}/${total}`,
  movesLeft:n=>`剩余 ${n} 步`, timeLeft:'剩余时间', comboTime:'连锁剩余时间',
  launch:'开始', backLevels:'关卡选择', retryLevel:'重试', nextLevel:'下一关',
  levelWon:'通关成功！', levelLost:'闯关失败', allLevels:'20 关全部通关！',
  movesOut:'步数用完，已没有可合成或交付的物品。', timeOut:'时间到了，再试一次吧！',
  noActions:'已没有可合成或交付的物品。',
  starsEarned:n=>`获得 ${n}/3 星`, replay:'再来一局', blitzTitle:'限时挑战',
  starTargets:'星级条件：通关时剩余生命', starTarget:n=>`${n} 星`,
  starHud:(two,three)=>`通关生命：1 星 1–${two-1} · 2 星 ${two}–${three-1} · 3 星 ${three}+`,
  victoryHp:n=>`通关剩余生命：${n} / 10`,
  score:n=>`得分：${n}`, combo:(n,s)=>`×${n} 连锁 · ${s} 秒`, noCombo:'暂无连锁',
  blitzMerged:(from,to,n)=>`${itemName(from)} ×2 → ${itemName(to)}！获得 ${n} 分。`,
  blitzDone:'挑战结束！', newBest:'刷新纪录！'
});

var START_ITEMS=[[1,1,1],[1,2,1],[1,4,2]];
var LEGACY_LAYOUT={width:6,height:6};
function layoutFromTuples(tuples){
  return tuples.map(function([r,c,tier]){return {r:r,c:c,tier:tier};});
}
var viewIds=['mode-menu','level-menu','play-area'];
function showView(id){
  viewIds.forEach(function(view){document.getElementById(view).hidden=view!==id;});
  document.getElementById('btn-modes').hidden=id==='mode-menu';
  document.getElementById('shop-panel').hidden=mode!=='endless';
  document.getElementById('challenge-hud').hidden=!run;
  shopEntry.hidden=!SHOP_OPEN||id==='play-area';
  coinsDisplay.setAttribute('aria-controls',id==='play-area'?'workshop-overlay':'shop-overlay');
  coinsDisplay.disabled=id!=='play-area'&&!SHOP_OPEN;
  updateCoinsUI();
  if(renderer){
    var mount=document.getElementById(id==='play-area'?'canvas-wrapper':'home-scenery');
    if(renderer.domElement.parentElement!==mount)mount.prepend(renderer.domElement);
    if(id==='mode-menu')drawHome();
  }
  renderTools();
  updateDecreeBadge();
}
function renderModeStatus(){
  var bestTier=endlessBest;
  document.getElementById('endless-status').textContent=text(bestTier?'endlessTier':endlessSave?'continueMode':'newRun',bestTier);
  document.getElementById('levels-status').textContent=text('levelCount',Object.keys(challengeProgress.levels.stars).length,LEVELS.length);
  document.getElementById('blitz-status').textContent=text('bestScore',challengeProgress.blitzBest);
}
function starMarkup(count){
  return '<span class="level-stars" aria-hidden="true">'+[1,2,3].map(function(n){
    return uiIcon(n<=count?'star':'star_outline');
  }).join('')+'</span>';
}
function updateLevelLabels(){
  document.querySelectorAll('.level-btn').forEach(function(btn){
    var id=Number(btn.dataset.level),key=btn.disabled?'levelLocked':'levelRank';
    var label=text(key,id,challengeProgress.levels.stars[id]||0);
    btn.setAttribute('aria-label',label);btn.title=label;
  });
}
function showLevels(){
  mode=null;run=null;workshop=null;
  document.getElementById('toast-container').replaceChildren();
  var grid=document.getElementById('level-grid'),progress=challengeProgress.levels;
  grid.replaceChildren();
  LEVELS.forEach(function(_,i){
    var id=i+1,btn=document.createElement('button');
    btn.type='button';btn.className='level-btn';btn.dataset.level=id;btn.disabled=id>progress.unlocked;
    btn.innerHTML='<strong>'+id+'</strong>'+(btn.disabled?'<span class="level-lock" aria-hidden="true"></span>':starMarkup(progress.stars[id]||0));
    btn.addEventListener('click',function(){showLevelBrief(id);});
    grid.appendChild(btn);
  });
  updateLevelLabels();showView('level-menu');
  document.getElementById('level-menu-title').focus({preventScroll:true});
}
function backToModes(){
  if(mergeInProgress&&!defeatedShopkeeper&&!run?.done)return;
  if(mapTransition)finishMapTransition();
  if(mode==='endless'&&raid){raidWave=Math.max(0,raidWave-1);raid=null;}
  if(mode==='endless')saveGame();
  mode=null;run=null;workshop=null;
  clearSelection();
  resetRaid(30);
  armTool(null);
  document.getElementById('overlay').classList.remove('show');
  document.getElementById('challenge-overlay').classList.remove('show');
  document.getElementById('toast-container').replaceChildren();
  if(renderer)cancelCanvasPointer();
  renderModeStatus();showView('mode-menu');syncGameDialog();
  document.getElementById('mode-title').focus({preventScroll:true});
}
function resizeBoard(){
  var wrapper=document.getElementById('canvas-wrapper'),width=wrapper.clientWidth,height=wrapper.clientHeight;
  if(!width||!height)return;
  var aspect=width/height,previousFit=defaultCameraRadius();
  renderer.setSize(width,height,false);
  if(camera.aspect===aspect)return;
  camera.aspect=aspect;
  camera.updateProjectionMatrix();
  var scale=defaultCameraRadius()/previousFit;
  camRadius*=scale;
  camTargetRadius*=scale;
  setCameraFromSpherical();
}
function resetBoard(){
  board=newBoard();itemGroup.clear();clearSelRing();cancelCanvasPointer();
  selected=null;mergeInProgress=false;trayQueue=[];
  preparedOffering=0;offerRequest=offerPenalty=null;offerRequestWave=0;
  structureProgress={};salvage={tools:{}};
  workshop={balance:0,entries:[],residentBounties:[]};
  postWorkshop('workshopOpening',WORKSHOP_OPENING);
  armedTool=null;
  combatNow=combatRemainder=0;setBattleSpeed(1);
  document.getElementById('btn-modes').disabled=false;
  // Let existing particle tweens finish and release their GPU resources.
  animQueue=animQueue.filter(function(tween){return tween.particles;});
  lockedCells=new Set();decree=null;decreeDateKey='';hero=TD.vitals({});defeatedShopkeeper=false;
  ghostSpawnCount=0;vipActive=false;
  resetRaid(mode==='blitz'?5:mode==='levels'?run.seconds?6:10:30);
  document.getElementById('toast-container').replaceChildren();
}
function enterBoard(){
  showView('play-area');resizeBoard();resetCamera();
  camRadius=camTargetRadius;camTheta=camTargetTheta;camPhi=camTargetPhi;camX=camTargetX;camZ=camTargetZ;setCameraFromSpherical();
  updateTileLockedVisuals(true);mountStructures();updateTrayUI();renderOffering();
  raidHud.hidden=defeatedShopkeeper;drawBattle();
  if(!defeatedShopkeeper)updateRaidHud();
  ghosts=Array.from({length:NUM_GHOSTS},function(_,i){return makeGhost(i);});
  renderGhosts();
  var recycleLabel='recycleTower';
  recycleButton.dataset.copyLabel=recycleButton.dataset.copyTitle=recycleLabel;
  recycleButton.title=text(recycleLabel);recycleButton.setAttribute('aria-label',recycleButton.title);
  document.getElementById('btn-modes').focus({preventScroll:true});
}
function putItems(items,previous){
  var plan=TD.layoutPieces(items,previous,battleMap,freePlots());
  plan.placed.forEach(function(piece){placeItemMesh(piece.r,piece.c,piece.tier,false,piece);});
  if(plan.overflow.length)showToast('relocationLost');
}
function startEndless(restart){
  var data=restart===true?null:endlessSave;
  mode='endless';run=null;resetBoard();
  if(data)restoreEndless(data);
  else{
    endlessWaveCleared=false;
    raidWave=0;raidBosses=0;
    shelfSize=4;unlockCost=50;shelfExpandCost=100;shelf=Array(shelfSize).fill(null);
    battleMap=TD.classicMaps[0];board=newBoard();setPlotLocks(battleMap.locks.length);
    loadStructures();
    putItems(layoutFromTuples(START_ITEMS),LEGACY_LAYOUT);
  }
  enterBoard();updateCoinsUI();renderShopUI();
  if(defeatedShopkeeper){closeWorkshopAccount();showModal('heroLost');return;}
  if(!decree||decreeDateKey!==todayKey())showDecreeModal(null);
  saveGame();
}

var shopOverlay=document.getElementById('shop-overlay'),shopTab='cursor',shopReturnFocus,shopNotice;
var shopTabs=document.getElementById('shop-tabs'),shopGoods=document.getElementById('shop-goods');
var powerTools=document.getElementById('power-tools'),shopEntry=document.getElementById('open-shop');
// The menu wallet has no income in this build, so the cosmetics shop stays closed (planned after submission).
var SHOP_OPEN=false;
var shopClose=document.getElementById('close-shop'),toolButtons={};
var shopTabKeys={cursor:'shopCursor',board:'shopBoard',ghosts:'shopGhosts',pieces:'shopPieces',items:'shopItems'};
function shopName(id){return text('shopNames')[id];}
function getTotalStars(){return HauntedShop.totalStars(challengeProgress.levels.stars);}
function openMetaShop(){
  if(mode||!SHOP_OPEN)return;
  shopNotice=null;shopReturnFocus=document.activeElement;
  armTool(null);renderMetaShop();
  shopOverlay.classList.add('show');syncGameDialog();
}
function closeMetaShop(){
  shopOverlay.classList.remove('show');syncGameDialog();
  if(!activeDialog())(shopReturnFocus||shopEntry).focus({preventScroll:true});
}
HauntedShop.tabs.forEach(function(tab){
  var btn=document.createElement('button');
  btn.type='button';btn.id='shop-tab-'+tab;btn.dataset.tab=tab;
  btn.setAttribute('role','tab');btn.setAttribute('aria-controls',shopGoods.id);
  setCopy(btn,shopTabKeys[tab]);shopTabs.appendChild(btn);
  btn.addEventListener('click',function(){shopTab=tab;renderMetaShop();});
});
shopTabs.addEventListener('keydown',function(e){
  var keys=HauntedShop.tabs,index=keys.indexOf(shopTab);
  if(e.key==='ArrowRight')index=(index+1)%keys.length;
  else if(e.key==='ArrowLeft')index=(index+keys.length-1)%keys.length;
  else if(e.key==='Home')index=0;
  else if(e.key==='End')index=keys.length-1;
  else return;
  e.preventDefault();shopTabs.children[index].click();shopTabs.children[index].focus();
});
shopEntry.addEventListener('click',openMetaShop);
shopClose.addEventListener('click',closeMetaShop);

function renderMetaShop(){
  var stars=getTotalStars(),focusId=shopGoods.contains(document.activeElement)?document.activeElement.dataset.offer:null;
  var coinsEl=document.getElementById('shop-coins'),starsEl=document.getElementById('shop-stars');
  coinsEl.textContent=text('shopCoinsTotal',coins);starsEl.textContent=text('shopStarsTotal',stars);
  shopTabs.querySelectorAll('button').forEach(function(btn){
    var active=btn.dataset.tab===shopTab;
    btn.tabIndex=active?0:-1;btn.setAttribute('aria-selected',active);
  });
  shopGoods.setAttribute('aria-labelledby','shop-tab-'+shopTab);
  shopGoods.replaceChildren();
  var notice=document.getElementById('shop-notice');
  notice.textContent=shopNotice?text(shopNotice[0],shopName(shopNotice[1]),...shopNotice.slice(2)):'';
  HauntedShop.catalog[shopTab].forEach(function(item){
    if(item.id==='hammer')return;
    var offer=HauntedShop.offer(shopState,item,coins,stars),owned=shopState.owned.includes(item.id);
    var row=document.createElement('div');row.className='shop-good';row.dataset.product=item.id;
    row.dataset.rarity=offerRarity(item);
    row.classList.toggle('shop-equipped',offer==='shopEquipped');
    var preview=document.createElement('span');preview.className='shop-preview';preview.innerHTML=shopArtwork(item);
    var info=document.createElement('div');info.className='shop-good-info';
    var name=document.createElement('strong');name.textContent=shopName(item.id);info.appendChild(name);
    var details=document.createElement('span');details.className='shop-good-details';
    if(item.category==='items')details.textContent=text('walletToolStorage');
    else if(item.stars)details.textContent=text('shopRequire',item.stars);
    if(details.textContent)info.appendChild(details);
    var status=document.createElement('span');status.className='shop-good-status';
    var price=document.createElement('span');price.className='shop-price';price.textContent=text('shopPrice',item.price);
    status.append(price);
    if(item.category==='items'){
      var quantity=document.createElement('span');quantity.className='slot-corner';
      quantity.textContent=shopState.inventory[item.id];quantity.setAttribute('aria-label',text('shopStock',shopState.inventory[item.id]));
      preview.append(quantity);
    }else if(owned)status.append(' · '+text('shopOwn'));
    info.appendChild(status);
    var action=document.createElement('button');action.type='button';action.dataset.offer=item.id;
    action.className='btn btn-ghost btn-sm';action.textContent=text(offer);
    action.setAttribute('aria-label',text(offer)+': '+shopName(item.id));
    var available=offer==='shopBuy'||offer==='shopEquip';
    action.disabled=!available;
    action.addEventListener('click',function(){action.focus({preventScroll:true});buyOrEquip(item);});
    row.append(preview,info,action);shopGoods.appendChild(row);
  });
  if(focusId){
    var next=shopGoods.querySelector('[data-offer="'+focusId+'"]:not(:disabled)');
    (next||document.getElementById('shop-tab-'+shopTab)).focus({preventScroll:true});
  }
}
function buyOrEquip(item){
  if(mode)return;
  var offer=HauntedShop.offer(shopState,item,coins,getTotalStars());
  var notice;
  if(offer==='shopEquip'){
    shopState.equipped[item.category]=item.id;applyEquippedSkins();
    notice=['shopWorn',item.id];
  }else if(offer==='shopBuy'){
    coins-=item.price;
    if(item.category==='items'){
      shopState.inventory[item.id]++;
      notice=['shopRestocked',item.id,shopState.inventory[item.id]];
    }else{
      shopState.owned.push(item.id);notice=['shopBought',item.id];
    }
  }else return;
  shopNotice=notice;
  updateCoinsUI();
  persistGame();
}
function ghostOutfit(id){
  if(id==='plain')return '';
  return '<span class="ghost-outfit" data-outfit="'+id+'">'+
    (id==='jack'?pieceImage(2,'sprite','','classic'):artImage(PixelArt.icon(HauntedShop.byId[id].icon),'sprite'))+'</span>';
}
function shopArtwork(item){
  if(item.category==='cursor')return artImage(cursorIcons[item.id],'sprite');
  if(item.category==='board')return artImage(boardIcons[item.id],'sprite');
  if(item.category==='ghosts')return '<span class="ghost-look">'+actorMarkup('customer')+ghostOutfit(item.id)+'</span>';
  if(item.category==='pieces')return pieceImage(2,'sprite','',item.id);
  return item.id==='rainbow'?pieceImage(0,'sprite'):artImage(PixelArt.icon(item.icon),'sprite');
}
function dressGhost(icon){
  icon.querySelector('.ghost-outfit')?.remove();
  icon.insertAdjacentHTML('beforeend',ghostOutfit(shopState.equipped.ghosts));
}
function applyEquippedSkins(){
  var root=document.documentElement,skins=shopState.equipped;
  var cursor=cursorIcons[skins.cursor];
  if(cursor)root.style.setProperty('--equipped-cursor','url("'+cursor+'") 2 2,');
  root.dataset.boardSkin=skins.board;root.dataset.pieceSkin=skins.pieces;root.dataset.ghostOutfit=skins.ghosts;
  if(!renderer)return;
  updateTileLockedVisuals();
  scene.getObjectByName('boardRim').color.setHex({violet:0x9c9bdf,blood:0xff657b,gold:0xffba68,green:0x82ddab}[skins.board]);
  itemGroup.children.forEach(function(mesh){
    var data=mesh.userData;
    if(data.tier!==0)ShopVisuals.skin(data.visual,pieceMaterial);
  });
  document.querySelectorAll('.ghost-icon').forEach(dressGhost);
  if(pieceIcon(1))refreshPieceIcons();
}

function offerRarity(item){
  if(item.category==='items')return item.price>=150?'legendary':item.price>=100?'epic':item.price>=80?'rare':'common';
  return item.stars>=20?'legendary':item.stars?'epic':item.price>=80?'rare':'common';
}
HauntedShop.catalog.items.forEach(function(item){
  var btn=document.createElement('button');
  btn.type='button';btn.className='btn btn-ghost tool-btn';btn.dataset.tool=item.id;
  btn.dataset.rarity=offerRarity(item);
  btn.innerHTML=shopArtwork(item)+'<span class="tool-count" aria-hidden="true"></span>';
  btn.addEventListener('click',function(){activateTool(item);});
  toolButtons[item.id]=btn;powerTools.appendChild(btn);
});
function toolFits(id){
  return id==='time'?mode==='blitz':id==='moves'?mode==='levels'&&run?.moves!==undefined:!!mode;
}
function toolStock(id){return id==='hammer'?Infinity:salvage.tools[id]||0;}
function renderTools(){
  HauntedShop.catalog.items.forEach(function(item){
    var id=item.id,count=toolStock(id),btn=toolButtons[id],armed=armedTool===id;
    btn.hidden=!toolFits(id)||!count;btn.disabled=!!run?.done;
    var free=id==='hammer';
    var label=armed?text('toolCancel',shopName(id)):free?text('hammerFree'):text('toolUse',shopName(id),count);
    btn.setAttribute('aria-label',label);btn.title=label;
    btn.querySelector('.tool-count').textContent=free?text('toolFree'):count;
    if(id==='hammer'||id==='rainbow')btn.setAttribute('aria-pressed',armed);
    btn.classList.toggle('tool-empty',!count);
    btn.classList.toggle('tool-active',armed);
  });
}
function armTool(id){
  armedTool=id;
  var wrapper=document.getElementById('canvas-wrapper');
  if(id)wrapper.dataset.tool=id;
  else delete wrapper.dataset.tool;
  renderTools();
}
function activateTool(item){
  var id=item.id;
  if(!canPlay()||mergeInProgress||!toolFits(id))return;
  if(!toolStock(id))return;
  if(id==='hammer'||id==='rainbow'){
    if(armedTool===id){armTool(null);return;}
    clearSelection();armTool(id);showToast(id+'Aim');return;
  }
  if(id==='shuffle'&&!shufflePieces()){showToast('shuffleEmpty');return;}
  if(id==='time'){
    run.deadline+=10000;run.seconds+=10;run.tick=11;
  }else if(id==='moves')run.moves+=5;
  spendTool(id);
}
function useTargetTool(r,c){
  var cell=board[r][c],id=armedTool;
  if(id==='hammer'){
    if(!cell){showToast('hammerAim');return;}
    var pos=cell.mesh.position;
    spawnParticles(pos.x,pos.y+.2,pos.z,0xffa779,15);
    recyclePiece(r,c);armTool(null);return;
  }else{
    if(cell||!buildable(plotIndex(r,c))){showToast('rainbowAim');return;}
    placeItemMesh(r,c,0,true);
  }
  spendTool(id);
}
function shufflePieces(){
  var cells=board.flat().filter(Boolean),swapped=cells.slice();
  var different=cells.findIndex(function(cell){return cell.tier!==cells[0].tier;});
  if(different<0)return false;
  for(var i=swapped.length-1;i>0;i--){
    var j=Math.floor(Math.random()*(i+1));
    [swapped[i],swapped[j]]=[swapped[j],swapped[i]];
  }
  if(cells.every(function(cell,i){return cell.tier===swapped[i].tier;}))
    [swapped[0],swapped[different]]=[swapped[different],swapped[0]];
  var positions=cells.map(function(cell){return [cell.mesh.userData.r,cell.mesh.userData.c];});
  clearSelRing();selected=null;setHover(null);
  positions.forEach(function([r,c],i){
    var cell=swapped[i],mesh=cell.mesh;
    board[r][c]=cell;mesh.userData.r=r;mesh.userData.c=c;
    mesh.position.copy(cellPos(r,c));bounceScale(mesh,1.2,.32);
  });
  return true;
}
function spendTool(id){
  salvage.tools[id]--;
  armTool(null);
  if(mode==='endless')saveGame();else persistGame();
  playSound('merge');showToast(id+'Done');
  if(run)renderChallengeHud(combatNow);
}

function showChallengeDialog(title,args,content,actions){
  shopOverlay.classList.remove('show');
  var overlay=document.getElementById('challenge-overlay');
  setCopy(document.getElementById('challenge-dialog-title'),title,...args);
  var body=document.getElementById('challenge-dialog-content');body.replaceChildren();
  content(body);
  var controls=document.getElementById('challenge-actions');controls.replaceChildren();
  actions.forEach(function([key,handler],i){
    var btn=document.createElement('button');
    btn.type='button';btn.className='btn '+(i?'btn-ghost btn-sm':'btn-primary');setCopy(btn,key);
    btn.addEventListener('click',function(){overlay.classList.remove('show');syncGameDialog();handler();});
    controls.appendChild(btn);
  });
  overlay.classList.add('show');syncGameDialog();
}
function copyLine(body,key,...args){
  var p=document.createElement('p');setCopy(p,key,...args);body.appendChild(p);return p;
}
function showStarTargets(body,id){
  var [two,three]=levelStarRequirements(id);
  copyLine(body,'starTargets').className='star-targets-title';
  var rows=document.createElement('dl');rows.className='star-targets';
  [[1,two-1],[two,three-1],[three,10]].forEach(function([min,max],i){
    var label=document.createElement('dt'),range=document.createElement('dd');
    setCopy(label,'starTarget',i+1);
    range.textContent=`${min}–${max}`;
    rows.append(label,range);
  });
  body.appendChild(rows);
}
function showLevelBrief(id){
  if(id<1||id>challengeProgress.levels.unlocked)return;
  var level=LEVELS[id-1];
  showChallengeDialog('level',[id],function(body){
    if(level.seconds){
      copyLine(body,'timedMission',level.seconds,timedWaveMinimum(id)).className='mission-label';
      copyLine(body,'timedQualification');
    }else{
      copyLine(body,'defendWaves',TD.wavesFor(id)).className='mission-label';
      copyLine(body,'movesLeft',level.moves);
    }
    showStarTargets(body,id);
  },[['launch',function(){startChallenge(id);}],['backLevels',showLevels]]);
}
function timedWaveMinimum(id){return Math.ceil(TD.wavesFor(id)/3);}

function startChallenge(id){
  var level=id?LEVELS[id-1]:null;
  mode=level?'levels':'blitz';
  run=level?{level:id,moves:level.moves,seconds:level.seconds,cleared:0}:{score:0,lastMerge:-Infinity,multiplier:0,seconds:BLITZ_SECONDS};
  run.tick=11;
  resetBoard();
  if(level){
    var band=TD.band(id);
    battleMap=TD.chooseMap(id,lastLevelMaps[band],Math.random,TD.classicMaps);
    lastLevelMaps[band]=battleMap.id;persistGame();
  }else battleMap=TD.classicMaps[0];
  loadStructures();
  setPlotLocks();
  board=newBoard();
  var extra=id>=16?[[2,0,6],[2,1,6],[2,2,5],[2,3,4],[2,4,4],[2,5,3]]:
    id>=11?[[2,0,5],[2,1,4],[2,2,3],[2,3,3],[2,4,2],[2,5,2]]:
    id>=6?[[2,0,3],[2,2,3],[2,4,2]]:[];
  putItems(layoutFromTuples(START_ITEMS.concat(extra)),LEGACY_LAYOUT);
  enterBoard();
  if(id)startMapTransition(null,performance.now());
  run.deadline=run.seconds?run.seconds*1000:Infinity;
  renderChallengeHud(combatNow);
  if(id)showToast('newBattleMap',battleMap.id);
}

function canPlay(){
  if(!mode||defeatedShopkeeper||hero.hp<=0||run?.done||mapTransition)return false;
  if(run&&combatNow+1e-7>=run.deadline){tickChallenge(run.deadline);return false;}
  return true;
}
function updateText(id,value){
  var el=document.getElementById(id);
  if(el.textContent!==value)el.textContent=value;
  return el;
}
function renderChallengeHud(now){
  var level=run.level?LEVELS[run.level-1]:null;
  var remaining=Math.max(0,Math.min((run.seconds??Infinity)*1000,run.deadline-now)),seconds=Math.ceil(remaining/1000);
  var hud=document.getElementById('challenge-hud');
  hud.classList.toggle('clock-rush',!!run.seconds&&seconds<=30);
  hud.classList.toggle('clock-urgent',!!run.seconds&&seconds<=10);
  updateText('challenge-title',level?text('level',run.level):text('blitzTitle'));
  updateText('challenge-limit',run.seconds?text('seconds',seconds):run.moves!==undefined?text('movesLeft',run.moves):'');
  var timeBar=document.getElementById('challenge-time');timeBar.hidden=!run.seconds;
  if(run.seconds){timeBar.max=run.seconds*1000;timeBar.value=remaining;}
  var goals=document.getElementById('challenge-goals');
  goals.hidden=!level;
  document.getElementById('challenge-stars').hidden=!level;
  if(level){
    updateText('challenge-goals',run.seconds?text('timedProgress',run.cleared,timedWaveMinimum(run.level)):text('defendWaves',TD.wavesFor(run.level)));
    updateText('challenge-stars',text('starHud',...levelStarRequirements(run.level)));
  }
  document.getElementById('blitz-stats').hidden=!!level;
  var chain=document.getElementById('blitz-chain');chain.hidden=!!level;
  if(!level){
    var left=Math.max(0,COMBO_WINDOW-(now-run.lastMerge));
    updateText('blitz-score',text('score',run.score));
    updateText('blitz-combo',left?text('combo',run.multiplier,(Math.ceil(left/100)/10).toFixed(1)):text('noCombo'));
    chain.value=left;
  }
}
function tickChallenge(now){
  if(run.done||defeatedShopkeeper||hero.hp<=0)return;
  renderChallengeHud(now);
  if(run.seconds){
    var seconds=Math.ceil((run.deadline-now)/1000);
    if(seconds>0&&seconds<=10&&seconds<run.tick){run.tick=seconds;playSound('tick');}
  }
  if(now<run.deadline||mergeInProgress)return;
  if(!run.level)finishBlitz();
  else if(run.cleared>=timedWaveMinimum(run.level))finishLevel();
  else finishLevel('timedShort');
}
function checkLevel(){if(run&&!run.done)renderChallengeHud(combatNow);}
function finishLevel(reason){
  var id=run.level,hp=hero.hp;
  var stars=reason?0:levelStars(id,hp);
  run.done=true;
  closeWorkshopAccount();
  if(offeringDraft)closeOffering();
  restoreBattlefield();resetRaid(10);drawBattle();
  if(stars){
    var progress=challengeProgress.levels;
    progress.stars[id]=Math.max(progress.stars[id]||0,stars);
    progress.unlocked=Math.max(progress.unlocked,Math.min(LEVELS.length,id+1));
    persistGame();
  }
  var actions=[];
  if(stars&&id<LEVELS.length)actions.push(['nextLevel',function(){showLevelBrief(id+1);}]);
  actions.push([stars?'replay':'retryLevel',function(){showLevelBrief(id);}]);
  actions.push(['backLevels',showLevels],['resultMenu',backToModes]);
  showChallengeDialog(stars?'levelWon':'levelLost',[],function(body){
    if(!stars){copyLine(body,reason||'heroLost');return;}
    body.insertAdjacentHTML('beforeend',starMarkup(stars));
    copyLine(body,'starsEarned',stars);
    copyLine(body,'victoryHp',hp);
    if(id===LEVELS.length)copyLine(body,'allLevels');
  },actions);
}
function finishBlitz(){
  run.done=true;
  closeWorkshopAccount();
  if(offeringDraft)closeOffering();
  restoreBattlefield();resetRaid(5);drawBattle();
  var record=run.score>challengeProgress.blitzBest;
  if(record)challengeProgress.blitzBest=run.score;
  persistGame();
  showChallengeDialog('blitzDone',[],function(body){
    if(defeatedShopkeeper)copyLine(body,'heroLost');
    copyLine(body,'score',run.score).className='result-score';
    copyLine(body,'bestScore',challengeProgress.blitzBest);
    if(record)copyLine(body,'newBest').className='result-highlight';
  },[['replay',function(){startChallenge(0);}],['resultMenu',backToModes]]);
}

Object.assign(GAME_COPY.en,{
  walletTitle:'Wallet',walletBalance:n=>`Wallet: ${n} coins`,workshopTitle:'Workshop',
  workshopBalance:n=>`Workshop: ${n} coins`,workshopLedger:'Workshop ledger',workshopClose:'Close ledger',
  workshopOpening:'Opening grant',workshopSupply:'Wave supplies',workshopBonus:'Defense bonus',
  workshopOrder:'Guest order',workshopPurchase:'Piece purchase',workshopPlot:'Plot unlocked',
  workshopShelf:'Shelf expansion',workshopExpired:'Unused coins expired',
  workshopUnavailable:'You need 12 workshop coins.',
  workshopRaidBounty:'Raid bounty',workshopResidentBounty:'Resident bounty',workshopHarvest:'Decree supplies',
  workshopBuy:n=>`Buy · ${n}`,workshopBuyDetail:(name,price)=>`Buy ${name} for ${price} workshop coins`,
  walletToolStorage:'Saved inventory · unavailable in classic battles',
  gameSettings:'Settings',screenShake:'Screen shake',resetProgress:'Reset progress',
  resetProgressConfirm:'Erase all progress: Endless run, best tier, level stars, coins and shop items? This cannot be undone.',raidBanner:'Night raid incoming!',raidWaveLabel:(n,max)=>max?`Wave ${n} / ${max}`:`Wave ${n}`,
  raidBatch:(i,total,n)=>`${i}/${total} batches · ${n} left`,raidBreak:n=>`Next wave in ${n}s`,patienceWant:(t,n)=>`A spirit wants a tier ${t}+ offering · ${n} s`,patiencePaused:(t,n)=>`Tier ${t}+ offering · ${n} s (paused during the raid)`,patienceLost:n=>`Patience gone: ${n} raider${n>1?'s join':' joins'} the next wave`,
  impName:'Imp',heavyName:'Heavy Ghost',flyingName:'Flying Ghost',eliteName:'Horned Elite',bossName:'The Hollow King',bossIncoming:'BOSS INCOMING!',
  bossHealth:(n,max)=>`${n} / ${max} HP`,bossHealthLabel:'Boss health',bossShuffle:'The Hollow King reshaped the battlefield!',
  bossDown:'The Hollow King is defeated!',raidVictory:'Invasion repelled!',raidSurvived:'You survived the wave.',
  timedMission:(seconds,waves)=>`Survive ${seconds}s and clear at least ${waves} waves.`,
  timedProgress:(cleared,needed)=>`Waves cleared: ${cleared} / ${needed} minimum`,
  timedShort:'Time is up. You didn’t clear enough waves.',
  timedQualification:'Defeat at least half the enemies in a wave for it to count.',
  bossLoot:id=>`Boss loot for this run: ${shopName(id)} ×1`,
  heroHealth:'Shopkeeper health',heroEnergy:'Pumpkin Shock charge',heroCast:'Cast Pumpkin Shock',heroOffer:'Shopkeeper',
  calm:'Calm',nervous:'Nervous',scared:'Scared',trembling:'Trembling',
  heroHit:(kind,n)=>`${raidEnemyName(kind)} reached the shopkeeper. −${n} HP`,heroLost:'The shopkeeper ran out of health.',
  earlyWave:'Start the next wave early',recycleTower:'Recycle the selected piece (no refund)',
  battleSpeed:'Battle speed',speedOption:n=>`Battle speed: ${n}×`,
  speedUnlockTwo:'Unlock 2× by clearing 5 levels.',speedUnlockThree:'Unlock 3× by clearing 10 levels or earning three stars on levels 1–5.',
  hammerFree:'Hammer: recycle a piece for free (no refund)',toolFree:'Free',
  roadBlocked:'Enemies travel here. Build on an open plot.',plotDisrupted:'The Hollow King blocked this plot for the wave.',
  noBuildMoves:'No placements left. You can still merge and defend.',defendWaves:n=>`Survive ${n} waves.`,
  offerReward:(hp,energy)=>`Offering accepted. +${hp} HP · ${energy}% charge`,
  offerWait:n=>`Next offering in ${n}s.`,
  offerFull:'Health and charge are full. Keep the offering for later.',offerRequestOpen:t=>`A spirit asks for a tier ${t}+ offering within 20 s.`,offerRequestMet:'The spirit is satisfied. No extra raiders.',offerRequestLost:n=>`The spirit lost patience: ${n} extra raider${n>1?'s':''} next wave.`,offerPenaltyArrive:n=>`${n} penalty raider${n>1?'s':''} (no reward) join the wave.`,
  shiftShelved:tier=>`No room after the shake-up: tier ${tier} moved to the shelf.`,
  recyclePrompt:tier=>`Recycle this tier ${tier} piece? It is gone for good and returns no coins.`,
  recycleEmpty:'Piece recycled. No coins returned.',relocationLost:'No room to relocate a piece.',shiftKept:'No room after the shake-up: the piece stays on its plot.',
  selectionLabel:'Selection',clearSelection:'Clear selection',selectionRange:n=>`Range: ${n.toFixed(2).replace(/\.?0+$/,'')} tiles`,
  attackCooldown:n=>`${n}s cooldown`,possessionTiming:'5s hold · 7s skill cooldown · 1.6s peck',
  possessedHost:'Possessed host',possessionWindup:'Possession windup',
  hostImmune:'Cannot be possessed again this wave',
  salvageTool:name=>`${name} ×1`,salvagePlot:'New build plot',salvageCoins:n=>`+${n} workshop coins`,workshopStructure:'Structure salvage',structureHP:(n,max)=>`${n} / ${max} HP`,
  lamppost:'Lamppost',pumpkins:'Pumpkin pile',graves:'Gravestones',crate:'Supply crate',altar:'Ritual altar',cabin:'Abandoned cabin',
  tree:'Twisted tree',rocks:'Fieldstones',bush:'Thicket',
  unlockPlot:(r,c,cost)=>`Unlock plot ${r}, ${c} · ${cost} workshop coins`,
  cat:'Mutant cat',raven:'Raven',skeleton:'Skeleton',zombie:'Zombie',scarecrow:'Scarecrow',specter:'Specter',vampire:'Vampire',
  residentDefeated:kind=>`${text(kind)} defeated`,
  structureBroken:(kind,type,value)=>`${text(kind)} destroyed · ${lootCopy({type,value})}`,
  shockCast:'Pumpkin Shock!',shockWait:'Pumpkin Shock is charged. Wait for enemies to enter.',
  shockCharged:'Pumpkin Shock ready! Tap the shopkeeper.',
  newBattleMap:id=>`Battlefield: ${text('mapNames',id)}`,
  mapNames:id=>['Ghost Trail','Fogwood Path','Pumpkin Maze','Graveyard Bend','Twilight Switchback','Blood Moon Arcade',
    'Lantern Causeway','Hollow Crossing','Witchlight Pass','Midnight Spiral','Crypt Ascent','The King’s Labyrinth'][id],
  endlessDesc:'Build towers, fill orders, and survive the night.',blitzDesc:'Chain merges, defeat enemies, and beat your high score.'
});
Object.assign(GAME_COPY.zh,{
  walletTitle:'钱包',walletBalance:n=>`钱包：${n} 金币`,workshopTitle:'工坊币',
  workshopBalance:n=>`工坊币：${n}`,workshopLedger:'工坊账本',workshopClose:'关闭账本',
  workshopOpening:'开局配给',workshopSupply:'波后补给',workshopBonus:'防守补助',
  workshopOrder:'顾客订单',workshopPurchase:'采购棋子',workshopPlot:'解锁格子',
  workshopShelf:'扩建货架',workshopExpired:'未用工坊币已作废',
  workshopUnavailable:'需要 12 工坊币。',
  workshopRaidBounty:'夜袭赏金',workshopResidentBounty:'居民赏金',workshopHarvest:'法令补给',
  workshopBuy:n=>`采购 · ${n}`,workshopBuyDetail:(name,price)=>`花 ${price} 工坊币采购${name}`,
  walletToolStorage:'保存在局外库存 · 经典战斗不可用',
  gameSettings:'设置',screenShake:'屏幕震动',resetProgress:'重置进度',
  resetProgressConfirm:'将清除全部进度：无尽模式存档、最高纪录、关卡星级、金币和商店物品。此操作无法撤销，确定吗？',raidBanner:'夜袭即将来临！',raidWaveLabel:(n,max)=>max?`第 ${n} 波 / 共 ${max} 波`:`第 ${n} 波`,
  raidBatch:(i,total,n)=>`${i}/${total} 批 · 剩 ${n} 只`,raidBreak:n=>`下一波还有 ${n} 秒`,patienceWant:(t,n)=>`幽灵索要 ${t} 阶或更高的供品 · 剩 ${n} 秒`,patiencePaused:(t,n)=>`${t} 阶以上供品 · 剩 ${n} 秒（入侵中暂停）`,patienceLost:n=>`忍耐耗尽：下一波追加 ${n} 只追兵`,
  impName:'小鬼',heavyName:'胖鬼',flyingName:'飞鬼',eliteName:'长角精英',bossName:'空洞之王',bossIncoming:'BOSS 来袭！',
  bossHealth:(n,max)=>`${n} / ${max} 生命`,bossHealthLabel:'Boss 生命值',bossShuffle:'空洞之王打乱了战场！',
  bossDown:'空洞之王已被击败！',raidVictory:'入侵已击退！',raidSurvived:'已守过这一波。',
  timedMission:(seconds,waves)=>`守住 ${seconds} 秒，并至少清完 ${waves} 波。`,
  timedProgress:(cleared,needed)=>`已清完 ${cleared} 波 · 至少 ${needed} 波`,
  timedShort:'时间到了，尚未清完要求的波数。',
  timedQualification:'每波须击败至少半数敌人，才计入清波进度。',
  bossLoot:id=>`Boss 掉落（仅本局）：${shopName(id)} ×1`,
  heroHealth:'店主生命值',heroEnergy:'南瓜冲击能量',heroCast:'释放南瓜冲击',heroOffer:'店主',
  calm:'平静',nervous:'紧张',scared:'惊恐',trembling:'颤抖',
  heroHit:(kind,n)=>`${raidEnemyName(kind)}冲到店主身边，扣除 ${n} 点生命。`,heroLost:'店主的生命值耗尽了。',
  earlyWave:'提前开启下一波',recycleTower:'回收所选棋子（不返币）',
  battleSpeed:'战斗倍速',speedOption:n=>`战斗倍速：${n} 倍`,
  speedUnlockTwo:'通关 5 个关卡即可解锁 2 倍速。',speedUnlockThree:'通关 10 个关卡，或第 1–5 关全部三星，即可解锁 3 倍速。',
  hammerFree:'锤子：免费回收棋子（不返币）',toolFree:'免费',
  roadBlocked:'这是怪物路线，请在空闲建造格上放置棋子。',plotDisrupted:'此格本波已被空洞之王封锁。',
  noBuildMoves:'放置步数已用完，仍可合成和防守。',defendWaves:n=>`守住 ${n} 波入侵。`,
  offerReward:(hp,energy)=>`上供成功。+${hp} 生命 · 能量 ${energy}%`,
  offerWait:n=>`还需 ${n} 秒才能再次上供。`,
  offerFull:'生命和能量都已满，先留着这份供品。',offerRequestOpen:t=>`幽灵索要 ${t} 阶或更高的供品，限 20 秒。`,offerRequestMet:'幽灵满意了，不会追加怪。',offerRequestLost:n=>`幽灵失去耐心：下一波追加 ${n} 只怪。`,offerPenaltyArrive:n=>`${n} 只上供追兵加入本波（击杀无奖励）。`,shiftShelved:tier=>`战场变动后没有空位：${tier} 阶棋子已放上货架。`,shiftKept:'战场变动后没有空位：这枚棋子留在原地。',recyclePrompt:tier=>`确定回收这枚 ${tier} 阶棋子？回收后无法找回，也不返还工坊币。`,recycleEmpty:'已回收棋子，不返还工坊币。',relocationLost:'没有空位可搬迁，已移除棋子。',
  selectionLabel:'当前选择',clearSelection:'取消选择',selectionRange:n=>`射程：${n.toFixed(2).replace(/\.?0+$/,'')} 格`,
  attackCooldown:n=>`冷却 ${n} 秒`,possessionTiming:'附身 5 秒 · 技能冷却 7 秒 · 啄击 1.6 秒',
  possessedHost:'附身宿主',possessionWindup:'附身蓄势',
  hostImmune:'本波不会再次被附身',
  salvageTool:name=>`${name} ×1`,salvagePlot:'新增建造格',salvageCoins:n=>`+${n} 工坊币`,workshopStructure:'拆除建筑',structureHP:(n,max)=>`${n} / ${max} 生命`,
  lamppost:'灯柱',pumpkins:'南瓜堆',graves:'墓碑堆',crate:'补给木箱',altar:'仪式祭坛',cabin:'废弃小屋',
  tree:'枯树',rocks:'乱石堆',bush:'灌木丛',
  unlockPlot:(r,c,cost)=>`解锁格子 ${r}、${c} · ${cost} 工坊币`,
  cat:'变异猫',raven:'乌鸦',skeleton:'骷髅',zombie:'僵尸',scarecrow:'稻草人',specter:'幽灵',vampire:'吸血鬼',
  residentDefeated:kind=>`${text(kind)}已击倒`,
  structureBroken:(kind,type,value)=>`${text(kind)}已摧毁 · ${lootCopy({type,value})}`,
  shockCast:'南瓜冲击！',shockWait:'南瓜冲击已充满，等待怪物进场。',shockCharged:'南瓜冲击已充满！点店主释放。',newBattleMap:id=>`战场：${text('mapNames',id)}`,
  mapNames:id=>['幽灵小径','雾林小道','南瓜迷宫','墓园弯道','暮色折径','血月回廊',
    '长灯堤道','空洞渡口','女巫隘道','午夜螺旋','地窖长坡','亡王迷宫'][id],
  endlessDesc:'布置炮塔、招待客人，守住你的小店。',blitzDesc:'连续合成、击退怪物，刷新最高分。'
});

// ═══════════════════════════════════════════════════════════
//  BOOTSTRAP
// ═══════════════════════════════════════════════════════════
function showFallback(){
  var note=document.createElement('p');note.className='board-fallback';note.setAttribute('role','status');
  setCopy(note,'fallback');
  document.getElementById('canvas-wrapper').replaceChildren(note);
}

async function startGame(){
  loadSavedProgress();
  renderModeStatus();updateCoinsUI();applyEquippedSkins();
  try{
    initThree();
    await BattleScenery.atlasReady;
    await ClassicArt.prepare();
    makeThumbnails();
    await initSprites();
    applyEquippedSkins();
    showView('mode-menu');
    document.querySelectorAll('button.mode-card').forEach(function(btn){btn.disabled=false;});
    requestAnimationFrame(function(t){lastTime=t;animate(t);});
  }catch(e){
    console.error('Game init failed:',e);
    showView('play-area');
    showFallback();
  }
}

window.addEventListener('beforeunload',function(){
  if(mapTransition)finishMapTransition();
  else saveGame();
});

if(document.readyState==='complete'){startGame();}
else{window.addEventListener('load',startGame);}

document.getElementById('btn-restart').addEventListener('click',function(){hideModal();startEndless(true);});
document.getElementById('btn-result-menu').addEventListener('click',backToModes);
document.getElementById('mode-endless').addEventListener('click',function(){startEndless(false);});
document.getElementById('mode-levels').addEventListener('click',showLevels);
document.getElementById('mode-blitz').addEventListener('click',function(){startChallenge(0);});
document.getElementById('btn-modes').addEventListener('click',backToModes);
applyPageCopy();
