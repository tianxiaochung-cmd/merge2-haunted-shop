/**
 * Merge-2 Haunted Shop  –  game.js
 * Step 6: orbit camera, compact layout, VIP ghosts, Daily Decree, Night Raids
 * Three.js r148 UMD global (vendor/three.min.js)
 */

// ═══════════════════════════════════════════════════════════
//  DATA
// ═══════════════════════════════════════════════════════════
var ITEMS = [
  { tier:1, sprite:'candle',          mergeCoins:10,  orderReward:15   },
  { tier:2, sprite:'pumpkin',         mergeCoins:20,  orderReward:30   },
  { tier:3, sprite:'bat-candy',       mergeCoins:40,  orderReward:60   },
  { tier:4, sprite:'ghost-cookie',    mergeCoins:80,  orderReward:120  },
  { tier:5, sprite:'witch-potion',    mergeCoins:160, orderReward:240  },
  { tier:6, sprite:'haunted-lantern', mergeCoins:320, orderReward:480  },
  { tier:7, sprite:'skull-cake',      mergeCoins:640, orderReward:960  },
  { tier:8, sprite:'golden-pumpkin',  mergeCoins:0,   orderReward:1500 },
];

var SHELF_RATE   = 10;
var BUY_PRICES   = [10,20,40,80,160,320,640,1280];
var GHOST_NAMES  = ['Boo','Casper Jr.','Mimi','Wisp','Spooky','Luna','Pip','Nox'];
var ORDER_WEIGHTS= [{tier:1,w:40},{tier:2,w:30},{tier:3,w:20},{tier:4,w:10}];
var VIP_WEIGHTS  = [{tier:3,w:40},{tier:4,w:35},{tier:5,w:25}];
var TRAY_WEIGHTS = [{tier:1,w:55},{tier:2,w:33},{tier:3,w:12}];
var NUM_GHOSTS   = 3;
var LOCKED_CELLS = [[4,4],[4,5],[5,3],[5,4],[5,5],[3,5]];
var SAVE_KEY     = 'haunted-shop-save-v1';
var ASSETS       = 'vendor/assets/';
var UI_ICONS     = ASSETS+'kenney-ui/PNG/Default/';
var reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
var textureLoader;
var particleMaps = {};
var audioClips = {
  click:'ui-sfx/click1.wav', merge:'ui-sfx/switch8.wav', coins:'rpg/handleCoins.ogg',
  serve:'rpg/metalClick.ogg', warning:'rpg/creak2.ogg', hit:'rpg/metalLatch.ogg', tick:'ui-sfx/click2.wav',
  banish:'rpg/metalPot3.ogg', bossDown:'rpg/handleCoins2.ogg'
};
var muted=false, backgroundMusic, raidAudio;
var playingSounds=new Set();
try{muted=localStorage.getItem('haunted-shop-muted')==='1';}catch(e){}

function playSound(name){
  if(muted)return;
  var clip=new Audio(ASSETS+'kenney-audio/'+audioClips[name]);
  clip.volume=name==='click'||name==='tick'?0.25:0.52;
  playingSounds.add(clip);
  function remove(){playingSounds.delete(clip);}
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

var muteInput=document.getElementById('audio-muted');
muteInput.checked=muted;
muteInput.addEventListener('change',function(){
  muted=muteInput.checked;
  try{localStorage.setItem('haunted-shop-muted',muted?'1':'0');}catch(e){}
  if(!muted){startMusic();playSound('click');return;}
  raidSignals.forEach(function(signal){signal.stop();});raidSignals.clear();
  if(backgroundMusic)backgroundMusic.pause();
  playingSounds.forEach(function(clip){clip.pause();});playingSounds.clear();
});
document.addEventListener('click',function(e){
  var settings=document.getElementById('game-settings');
  if(settings.open&&!settings.contains(e.target))settings.open=false;
  if(e.target.closest('#mute-control,#shake-control,#language-switch'))return;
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
var COLS        = 6;
var ROWS        = 6;
var CELL        = 1.0;          // slightly tighter grid
var TILE_SIZE   = CELL - 0.08;
var BOARD_Y     = 0;
var CAM_THETA   = 0.59;

// ═══════════════════════════════════════════════════════════
//  GAME STATE
// ═══════════════════════════════════════════════════════════
var coins           = 0;
var board           = newBoard();
var lockedCells     = new Set();
var trayQueue       = [];
var selected        = null;
var ghosts          = [];
var mergeInProgress = false;
var shelf           = [];
var shelfSize       = 4;
var pendingCoins    = 0;
var lastTickMs      = 0;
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
var raid=null,raidImps=[],raidNextAt=120,raidWarning=false,gameStartMs=0;
var raidBannerUntil=0,raidResultTimer,raidShakeMotion,raidSignals=new Set();
var mode=null, run=null, endlessSave=null, challengeProgress=readChallengeProgress({});
var endlessPending=0;
var shopState=HauntedShop.read({});
var armedTool=null;

function newBoard(){
  var b=[];
  for(var r=0;r<ROWS;r++){b.push([]);for(var c=0;c<COLS;c++)b[r].push(null);}
  return b;
}

// ═══════════════════════════════════════════════════════════
//  SAVE / LOAD
// ═══════════════════════════════════════════════════════════
function saveGame(){
  if(mode!=='endless'||mergeInProgress)return;
  var boardData=[];
  for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++)
    if(board[r][c])boardData.push({r:r,c:c,tier:board[r][c].tier});
  endlessSave={
    board:boardData,
    shelf:shelf.map(function(s){return s?s.tier:null;}),
    shelfSize:shelfSize, unlockCost:unlockCost, shelfExpandCost:shelfExpandCost,
    lockedCells:Array.from(lockedCells), lastSeen:Date.now(),
    decree:decree, decreeDateKey:decreeDateKey,
  };
  persistGame();
}

function persistGame(){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify(Object.assign({},endlessSave,challengeProgress,shopState,{
    coins:coins,endlessStarted:!!endlessSave,raidWave:raidWave,raidBosses:raidBosses,raidShake:raidShake
  })));}catch(e){}
}
function loadSavedProgress(){
  try{
    var data=JSON.parse(localStorage.getItem(SAVE_KEY))||{};
    challengeProgress=readChallengeProgress(data);
    if(Number.isFinite(data.coins))coins=data.coins;
    raidWave=Number.isSafeInteger(data.raidWave)&&data.raidWave>0?data.raidWave:0;
    raidBosses=Number.isSafeInteger(data.raidBosses)&&data.raidBosses>=0?data.raidBosses:0;
    raidShake=data.raidShake!==false;
    document.getElementById('raid-shake').checked=raidShake;
    if(data.endlessStarted!==false&&Array.isArray(data.board))endlessSave=data;
    shopState=HauntedShop.read(data);
  }catch(e){}
}
function restoreEndless(data){
  shelfSize=data.shelfSize||4;
  unlockCost=data.unlockCost||50;
  shelfExpandCost=data.shelfExpandCost||100;
  lockedCells=new Set(data.lockedCells||[]);
  decree=data.decree||null;
  decreeDateKey=data.decreeDateKey||'';
  var savedShelf=data.shelf||[];
  shelf=Array.from({length:shelfSize},function(_,i){return savedShelf[i]?{tier:savedShelf[i]}:null;});
  (data.board||[]).forEach(function(cell){
    if(cell.r>=0&&cell.r<ROWS&&cell.c>=0&&cell.c<COLS&&Number.isInteger(cell.tier)&&cell.tier>=0&&cell.tier<=8)
      placeItemMesh(cell.r,cell.c,cell.tier,false);
  });
}

// ═══════════════════════════════════════════════════════════
//  DECREE HELPERS
// ═══════════════════════════════════════════════════════════
function todayKey(){var d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}

function decreeMult(type){
  // Returns the multiplier for a decree effect; default 1 if no decree or wrong type
  if(!decree) return 1;
  if(type==='shelf'   && decree==='harvest')     return 1.25;
  if(type==='order'   && decree==='hospitality') return 1.20;
  if(type==='cost'    && decree==='expansion')   return 0.70;
  if(type==='ghostspd'&& decree==='rush')        return 0.80;
  return 1;
}

function orderReward(tier){
  return Math.floor(ITEMS[tier-1].orderReward * decreeMult('order'));
}

function effectiveCost(base){
  return Math.max(1, Math.floor(base * decreeMult('cost')));
}

function shelfEarningsPerMin(){
  var total=0;
  shelf.forEach(function(s){if(s)total+=ITEMS[s.tier-1].orderReward/SHELF_RATE;});
  return total * decreeMult('shelf');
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
var tileMeshes  = [];
var itemGroup;
var raycaster, ndcPointer;
var itemHitGeometry, itemHitMaterial, hoveredItem, updateEmbers;
var animQueue   = [];
var selRing     = null;
var idleT       = 0;
var ghostT      = 0;
var lastTime    = 0;

// Orbit camera state
var camTheta    = CAM_THETA;
var camPhi      = 0;      // azimuth
var camRadius   = 8;
var camTargetTheta = camTheta;
var camTargetPhi   = camPhi;
var camTargetRadius= camRadius;
var orbitDragging  = false;
var orbitLastX=0, orbitLastY=0;
var orbitTouchDist = 0;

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
  return new THREE.Vector3(-((COLS-1)*CELL)/2+c*CELL,BOARD_Y,-((ROWS-1)*CELL)/2+r*CELL);
}
function setCameraFromSpherical(){
  var x=camRadius*Math.sin(camTheta)*Math.sin(camPhi);
  var y=camRadius*Math.cos(camTheta);
  var z=camRadius*Math.sin(camTheta)*Math.cos(camPhi);
  camera.position.set(x,y,z);
  camera.lookAt(0,0,0);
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
var spriteImages={}, actorFrames={};

async function initSprites(){
  var data=window.SHOP_ASSETS;
  async function decode(src){
    var image=new Image();image.src=src;
    await image.decode();
    return image;
  }
  await Promise.all([
    ...Object.entries(data.sprites).map(async function(entry){
      spriteImages[entry[0]]=await decode(entry[1]);
    }),
    ...Object.entries(data.actors).map(async function(entry){
      actorFrames[entry[0]]=await Promise.all(entry[1].map(decode));
    }),
  ]);
  document.getElementById('offline-icon').src=spriteImages['haunted-lantern'].src;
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
  return '<img class="sprite" data-tier="'+def.tier+'" src="'+spriteImages[def.sprite].src+'" alt="'+itemName(def.tier)+'">';
}
function uiIcon(name){
  return '<img class="ui-icon" src="'+UI_ICONS+name+'.png" alt="">';
}
// ═══════════════════════════════════════════════════════════
//  ITEM MESH
// ═══════════════════════════════════════════════════════════
var pieceMaterials={}, rainbowGeometry, rainbowMaterial;
function pieceMaterial(base){
  var skin=shopState.equipped.pieces;
  if(skin==='classic')return base;
  if(!pieceMaterials[skin]){
    var material=base.clone();
    if(skin==='neon'){
      material.color.setHex(0xaedbff);material.emissive.setHex(0x8039ed);material.emissiveIntensity=.28;
      material.roughness=.36;
    }else{
      material.color.setHex(0xffbea6);material.roughness=1;material.flatShading=true;
    }
    pieceMaterials[skin]=material;
  }
  return pieceMaterials[skin];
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
    rainbowMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.18,
      emissive:0x4f223f,emissiveIntensity:.45});
  }
  return new THREE.Mesh(rainbowGeometry,rainbowMaterial);
}
function createItemMesh(tier){
  var mesh=tier===0?rainbowMesh():ShopVisuals.item(tier),base=mesh.material;
  if(tier!==0)mesh.material=pieceMaterial(base);
  var hit=new THREE.Mesh(itemHitGeometry,itemHitMaterial);
  hit.position.y=itemH(tier)/2;hit.scale.y=itemH(tier);
  mesh.add(hit);
  mesh.userData={type:'item',tier:tier,hit:hit,baseMaterial:base,drop:0,pop:0,stretch:1,hover:1};
  return mesh;
}

function placeItemMesh(r,c,tier,animate){
  if(animate===undefined)animate=true;
  var mesh=createItemMesh(tier);
  var pos=cellPos(r,c);
  mesh.position.copy(pos);
  mesh.userData.r=r;mesh.userData.c=c;
  itemGroup.add(mesh);board[r][c]={tier:tier,mesh:mesh};
  if(animate&&!reducedMotion.matches){
    mesh.position.y=mesh.userData.drop=.84;
    addTween({duration:0.37,ease:'bounce',update:function(t){mesh.userData.drop=.84*(1-t);}});
  }
  return mesh;
}
function removeFromScene(mesh){
  if(hoveredItem===mesh)setHover(null);
  itemGroup.remove(mesh);
}

// ═══════════════════════════════════════════════════════════
//  LOCKED TILE VISUALS
// ═══════════════════════════════════════════════════════════
function updateTileLockedVisuals(){
  tileMeshes.forEach(function(tile){
    var key=tile.userData.r+','+tile.userData.c;
    tile.material.color.set(tileColor(tile));
    tile.userData.lock.visible=lockedCells.has(key);
  });
}
function tileColor(tile){
  var r=tile.userData.r,c=tile.userData.c;
  return boardPalettes[shopState.equipped.board][lockedCells.has(r+','+c)?0:1+(r+c)%2];
}
var boardPalettes={
  violet:[0x372a38,0x585058,0x49434b],blood:[0x3a192b,0x823746,0x632739],
  gold:[0x442921,0xa15f2e,0x7d4826],green:[0x1e332f,0x467864,0x365e52]
};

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
}
function clearSelRing(){
  if(!selRing)return;
  scene.remove(selRing);selRing.geometry.dispose();selRing.material.dispose();selRing=null;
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
function flyTo(from,to,i,src){
  var el=document.createElement(src?'img':'i');
  el.className=src?'item-flight':'coin-fly';
  if(src){el.src=src;el.alt='';}
  el.setAttribute('aria-hidden','true');
  el.style.left=from.x+'px';el.style.top=from.y+'px';document.body.appendChild(el);
  var dx=to.x-from.x,dy=to.y-from.y;
  var motion=el.animate([
    {transform:'translate(-50%,-50%) scale(.72)',opacity:0},
    {transform:'translate(-50%,-50%) translate('+dx*.33+'px,'+(dy*.33-27-i*4)+'px) scale(1.12)',opacity:1,offset:.44},
    {transform:'translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale(.34)',opacity:0}
  ],{duration:src?365:515,delay:i*39,easing:'cubic-bezier(.23,.62,.3,1)',fill:'both'});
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
function ensureTray(){while(trayQueue.length<2)trayQueue.push(weightedRandom(TRAY_WEIGHTS));}
function updateTrayUI(){
  ensureTray();
  var curDef=ITEMS[trayQueue[0]-1],nxtDef=ITEMS[trayQueue[1]-1];
  var ce=document.getElementById('tray-current'),ne=document.getElementById('tray-next');
  ce.innerHTML=itemSprite(curDef);ce.className='tray-item current tier-'+curDef.tier;
  ne.innerHTML=itemSprite(nxtDef);ne.className='tray-item next tier-'+nxtDef.tier;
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
      var rew=g.isVIP?Math.floor(orderReward(g.tier)*2.5):orderReward(g.tier);
      var countdown=g.isVIP?' <span class="vip-timer" id="vip-timer-'+i+'">'+text('seconds',Math.max(0,Math.ceil(g.vipTimer)))+'</span>':'';
      card.innerHTML=
        '<span class="ghost-icon" id="ghost-icon-'+i+'">'+actorMarkup('customer')+
          (g.isVIP?'<img class="vip-crown" src="'+ASSETS+'fallback/crown.svg" alt="">':'')+'</span>'+
        '<div class="ghost-name"><span class="guest-name"></span>'+countdown+'</div>'+
        '<div class="ghost-order">'+
          '<span class="ghost-want">'+itemSprite(ITEMS[g.tier-1])+'</span>'+
          '<span class="ghost-reward">+'+(mode==='blitz'?rew*10:rew)+' '+uiIcon(mode==='blitz'?'star':'icon_circle')+'</span>'+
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
  var name=ghostName(ghost),reward=orderReward(ghost.tier);
  if(ghost.isVIP)reward=Math.floor(reward*2.5);
  card.querySelector('.guest-name').textContent=name;
  var label=mode==='blitz'?text('blitzOrder',name,ghost.tier,reward*10):text('orderSummary',name,ghost.tier,reward);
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
  setTimeout(function(){
    if(ghosts[slot]!==guest||run?.done)return;
    ghosts[slot]=makeGhost(slot);renderGhosts(slot);
    if(run?.level)checkLevel(performance.now());
  },Math.round(900*decreeMult('ghostspd')));
}
function tickGhostFloat(dt){
  ghostT+=dt;
  ghosts.forEach(function(g,i){
    var icon=document.getElementById('ghost-icon-'+i);
    if(!icon||g.state==='waiting')return;
    setActorFrame(icon.firstElementChild,'customer',ghostT+g.phase,6);
    if(!reducedMotion.matches) icon.style.transform='translateY('+(Math.sin(ghostT*2.5+g.phase)*3.5)+'px)';
    // VIP countdown
    if(g.isVIP&&g.state==='active'){
      g.vipTimer-=dt;
      updateVipTimer(document.getElementById('vip-timer-'+i),g.vipTimer);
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
  var earned=orderReward(ghost.tier);
  if(ghost.isVIP) earned=Math.floor(earned*2.5);
  var mesh=cell.mesh,worldPos=mesh.position.clone();
  var ghostEl=document.getElementById('ghost-icon-'+slot);
  clearSelRing();selected=null;board[r][c]=null;
  if(ghost.isVIP) vipActive=false;

  var from=screenPoint(worldPos.clone().add(new THREE.Vector3(0,itemH(cell.tier)*.5,0)));
  removeFromScene(mesh);
  if(ghostEl&&!reducedMotion.matches)flyTo(from,centerOf(ghostEl),0,spriteImages[ITEMS[cell.tier-1].sprite].src);
  playSound('serve');playSound('coins');
  if(mode==='endless')spawnCoinFly(ghostEl?centerOf(ghostEl):from);
  if(ghost.isVIP){
    spawnParticles(worldPos.x,worldPos.y+0.5,worldPos.z,0xffd700,40,'star_04');
    showToast('vipServed',earned);
  } else {
    spawnParticles(worldPos.x,worldPos.y+0.5,worldPos.z,0xffd700);
    showToast(mode==='blitz'?'blitzServed':'orderServed',ghost.name,ghost.tier,mode==='blitz'?earned*10:earned);
  }
  ghost.state='waiting';renderGhosts(slot);
  document.getElementById('ghost-'+slot).classList.add('ghost-served');
  replaceGuest(slot,ghost);
  showFloatLabel3D('+'+recordAction('serve',earned),worldPos);
  if(run?.level)checkLevel(performance.now());
}

// ═══════════════════════════════════════════════════════════
//  SHOP SHELF
// ═══════════════════════════════════════════════════════════
function tickShelfEarnings(nowMs){
  if(lastTickMs===0){lastTickMs=nowMs;return;}
  var elapsed=(nowMs-lastTickMs)/60000;lastTickMs=nowMs;
  var earned=shelfEarningsPerMin()*elapsed;
  if(earned>0){
    var prev=Math.floor(pendingCoins);pendingCoins+=earned;
    if(Math.floor(pendingCoins)!==prev)renderShopUI();
  }
}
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
  shelf[slotIdx]={tier:cell.tier};renderShopUI();saveGame();
  showToast('stocked',cell.tier);
}
function unshelve(slotIdx){
  if(!shelf[slotIdx])return;
  var target=null;
  for(var r=0;r<ROWS&&!target;r++)for(var c=0;c<COLS&&!target;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c))target={r:r,c:c};
  if(!target){showToast('noRoom');return;}
  var tier=shelf[slotIdx].tier;shelf[slotIdx]=null;
  placeItemMesh(target.r,target.c,tier,true);renderShopUI();saveGame();
  showToast('returned',tier);
}
function collectShelfCoins(){
  var amount=Math.floor(pendingCoins);
  if(amount<=0){showToast('nothingToCollect');return;}
  spawnCoinFly(centerOf(document.getElementById('btn-collect')));
  coins+=amount;pendingCoins-=amount;updateCoinsUI();renderShopUI();saveGame();
  playSound('coins');
  showToast('collected',amount);
}

function renderShopUI(){
  var panel=document.getElementById('shop-panel');if(!panel)return;
  var perMin=shelfEarningsPerMin().toFixed(1);
  var pending=Math.floor(pendingCoins);
  var lockedLeft=lockedCells.size;
  var slotsHtml='';
  for(var i=0;i<shelfSize;i++){
    var item=shelf[i];
    if(item){
      var def=ITEMS[item.tier-1],rpm=(def.orderReward*decreeMult('shelf')/SHELF_RATE).toFixed(1);
      slotsHtml+='<button type="button" class="shelf-slot occupied tier-'+def.tier+'" data-shelf-idx="'+i+'">'+
        itemSprite(def)+'<span class="shelf-rpm">'+text('perMinute',rpm)+'</span></button>';
    }else{
      slotsHtml+='<div class="shelf-slot empty" data-shelf-idx="'+i+'"><span class="shelf-empty-label">'+text('emptyShelf')+'</span></div>';
    }
  }
  var unlockEff=effectiveCost(unlockCost),expandEff=effectiveCost(shelfExpandCost);
  panel.innerHTML=
    '<div class="shop-header"><span class="shop-title">'+text('shopTitle')+'</span><span class="shop-rpm">'+text('perMinute',perMin)+'</span></div>'+
    '<div class="shelf-grid">'+slotsHtml+'</div>'+
    '<div class="shop-actions">'+
      '<button class="btn btn-gold btn-sm" id="btn-shelve">'+text('stock')+'</button>'+
      '<button class="btn btn-orange btn-sm" id="btn-collect"'+(pending>0?'':' disabled')+'>'+text('collect')+(pending>0?' +'+pending:'')+'</button>'+
    '</div>'+
    '<div class="shop-spend">'+
      '<button class="btn btn-ghost btn-sm" id="btn-buy-item">'+text('buy')+' '+BUY_PRICES[0]+uiIcon('icon_circle')+'</button>'+
      '<button class="btn btn-ghost btn-sm" id="btn-unlock-cell"'+(lockedLeft>0?'':' disabled hidden')+'>'+text('unlock')+' '+unlockEff+uiIcon('icon_circle')+' ×'+lockedLeft+'</button>'+
      '<button class="btn btn-ghost btn-sm" id="btn-expand-shelf">'+text('expand')+' '+expandEff+uiIcon('icon_circle')+'</button>'+
    '</div>';
  document.querySelectorAll('.shelf-slot.occupied').forEach(function(el){
    el.addEventListener('click',function(){unshelve(Number(el.dataset.shelfIdx));});
  });
  document.getElementById('btn-shelve').addEventListener('click',shelveSelected);
  document.getElementById('btn-collect').addEventListener('click',collectShelfCoins);
  document.getElementById('btn-buy-item').addEventListener('click',buyItem);
  var ub=document.getElementById('btn-unlock-cell');
  if(ub)ub.addEventListener('click',unlockCell);
  document.getElementById('btn-expand-shelf').addEventListener('click',expandShelf);
}

// ═══════════════════════════════════════════════════════════
//  COIN SPENDING
// ═══════════════════════════════════════════════════════════
function buyItem(){
  var price=BUY_PRICES[0];
  if(coins<price){showToast('buyPoor',price);return;}
  var target=null;
  for(var r=0;r<ROWS&&!target;r++)for(var c=0;c<COLS&&!target;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c))target={r:r,c:c};
  if(!target){showToast('noRoom');return;}
  coins-=price;updateCoinsUI();
  placeItemMesh(target.r,target.c,1,true);saveGame();
  showToast('bought',price);
  renderShopUI();
}
function unlockCell(){
  if(lockedCells.size===0){showToast('unlockedAll');return;}
  var cost=effectiveCost(unlockCost);
  if(coins<cost){showToast('unlockPoor',cost);return;}
  var key=Array.from(lockedCells)[0];lockedCells.delete(key);
  coins-=cost;unlockCost*=2;
  updateCoinsUI();updateTileLockedVisuals();renderShopUI();saveGame();
  showToast('unlocked');
}
function expandShelf(){
  if(shelfSize>=12){showToast('shelfMax');return;}
  var cost=effectiveCost(shelfExpandCost);
  if(coins<cost){showToast('expandPoor',cost);return;}
  coins-=cost;shelfExpandCost*=2;shelfSize+=2;shelf.push(null,null);
  updateCoinsUI();renderShopUI();saveGame();
  showToast('expanded',shelfSize);
}

// ═══════════════════════════════════════════════════════════
//  NIGHT RAID
// ═══════════════════════════════════════════════════════════
var raidWrapper=document.getElementById('canvas-wrapper'),raidBanner=document.getElementById('raid-banner');
var raidPortal=document.getElementById('raid-portal'),raidActors=document.getElementById('imp-container');
var raidHud=document.getElementById('raid-hud'),bossHud=document.getElementById('boss-hud');
var raidResult=document.getElementById('raid-overlay'),raidFlash=document.getElementById('raid-screen');
var raidBursts=document.getElementById('raid-bursts');

function raidPlan(number){
  var hp=Math.min(3,1+Math.floor((number-1)/3));
  return [3,4,5].map(function(size,index){
    var wave=Array.from({length:size},function(){return ['imp',hp];});
    if(index===2)wave.push(number%5===0?['boss',8]:['elite',2]);
    return wave;
  });
}
function raidHealthAfterHit(kind,hp,tier){
  if(kind==='boss')return tier===null||tier>=4?hp-1:hp;
  return tier>=hp?0:hp-1;
}
function raidReward(defeated){return 50+10*defeated;}
function resetRaid(firstAt){
  raid=null;raidImps=[];raidWarning=false;raidNextAt=firstAt;raidBannerUntil=0;
  gameStartMs=Date.now();raidActors.replaceChildren();raidPortal.replaceChildren();
  raidBursts.replaceChildren();clearTimeout(raidResultTimer);
  raidBanner.hidden=raidHud.hidden=bossHud.hidden=true;
  raidWrapper.classList.remove('raid-active');
  raidFlash.className='';raidResult.classList.remove('show');
  raidShakeMotion?.cancel();
  raidSignals.forEach(function(signal){signal.stop();});raidSignals.clear();
}
function persistRaid(){
  if(mode==='endless'&&!mergeInProgress)saveGame();
  else persistGame();
}
function playRaidSignal(roar){
  if(muted||raidAudio?.state!=='running')return;
  var now=raidAudio.currentTime,duration=roar?1.3:1.95;
  var signal=raidAudio.createOscillator(),filter=raidAudio.createBiquadFilter(),gain=raidAudio.createGain();
  signal.type='sawtooth';
  filter.type='lowpass';filter.frequency.value=roar?410:1380;filter.Q.value=roar?7:1;
  if(roar){
    signal.frequency.setValueAtTime(67,now);
    signal.frequency.exponentialRampToValueAtTime(116,now+.19);
    signal.frequency.exponentialRampToValueAtTime(33,now+duration);
    filter.frequency.setValueAtTime(540,now);
    filter.frequency.exponentialRampToValueAtTime(145,now+duration);
  }else{
    [400,770,400,770,400].forEach(function(f,i){signal.frequency.linearRampToValueAtTime(f,now+i*.43);});
  }
  gain.gain.setValueAtTime(.001,now);
  gain.gain.exponentialRampToValueAtTime(roar?.14:.065,now+.12);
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
  raidShakeMotion=document.getElementById('app').animate(frames.map(function([x,y]){
    return {transform:'translate('+x*distance+'px,'+y*distance+'px)'};
  }),{duration:strong?540:270});
}
function raidMessage(key,kind,until){
  setCopy(raidBanner,key);raidBanner.dataset.kind=kind;raidBanner.hidden=false;raidBannerUntil=until;
}
function tickRaid(now){
  if(raidBannerUntil&&now>=raidBannerUntil){raidBanner.hidden=true;raidBannerUntil=0;}
  if(raid){
    if(raid.nextAt){
      if(now>=raid.nextAt){raid.index++;startRaidWave(now);}
      else{
        var seconds=Math.ceil((raid.nextAt-now)/1000);
        if(raid.wait!==seconds){raid.wait=seconds;updateRaidHud();}
      }
    }else{
      raidImps.forEach(function(imp){
        if(!imp.el)return;
        var age=(now-raid.spawnedAt)/1000;
        moveRaidImp(imp,Math.min(1,age/(imp.kind==='boss'?38:25)),age);
        if(imp.walkT>=1){
          var stolen=Math.min(coins,imp.kind==='boss'?100:imp.kind==='elite'?40:20);
          coins-=stolen;raid.stolen+=stolen;updateCoinsUI();persistRaid();
          resolveImp(imp,false);
          showToast('raidStolen',imp.kind,stolen);
        }
      });
      checkRaidWave(now);
    }
    return;
  }
  var elapsed=(Date.now()-gameStartMs)/1000;
  var dialog=activeDialog();
  if(!raidWarning&&mode==='endless'&&dialog&&dialog!==shopOverlay&&elapsed>=raidNextAt-5){raidNextAt=elapsed+5;return;}
  if(!raidWarning&&elapsed>=raidNextAt-5){
    raidWarning=true;raidNextAt=Math.max(raidNextAt,elapsed+5);raidFlash.className='raid-warning';
    raidMessage('raidBanner','warning',0);playRaidSignal(false);
  }
  if(raidWarning&&elapsed>=raidNextAt){
    raidWarning=false;raidFlash.className='';raidBanner.hidden=true;
    raid={plan:raidPlan(++raidWave),index:0,defeated:0,stolen:0,nextAt:0,bossDrop:null};
    raidWrapper.classList.add('raid-active');raidHud.hidden=false;
    startRaidWave(now);persistRaid();
  }
}
function startRaidWave(now){
  raid.nextAt=0;raid.spawnedAt=now;
  var enemies=raid.plan[raid.index],boss=enemies.some(function(enemy){return enemy[0]==='boss';});
  var bossEscortLanes=[.08,.21,.34,.72,.88];
  raidPortal.dataset.boss=String(boss);
  raidPortal.innerHTML='<i class="rift"></i><i class="rift-core"></i><i class="rift-smoke"></i><i class="rift-smoke"></i>';
  raidImps=enemies.map(function([kind,hp],idx){
    var lane=document.createElement('div'),el=document.createElement('button');
    lane.className='imp-lane';el.type='button';el.className='imp imp-'+kind;el.dataset.imp=idx;
    el.innerHTML=actorMarkup('imp')+'<span class="imp-hp">'+hp+'</span>'+
      (kind==='boss'?'<img class="boss-crown" src="'+ASSETS+'fallback/crown.svg" alt="">':'');
    lane.appendChild(el);raidActors.appendChild(lane);
    var stride=idx/(enemies.length-1),escortLane=boss&&kind!=='boss'?bossEscortLanes[idx]:null;
    var imp={kind:kind,hp:hp,el:el,lane:lane,stride:kind==='boss'?.5:stride,escortLane:escortLane,walkT:0};
    moveRaidImp(imp,0,0);updateImpCopy(imp,idx);
    el.addEventListener('click',function(){attackImp(idx);});
    return imp;
  });
  if(boss){
    raidBosses++;persistRaid();
    raidMessage('bossIncoming','boss',now+3200);
    raidFlash.className='raid-boss-flash';playRaidSignal(true);shakeRaid(true);
  }else{
    playSound('warning');shakeRaid(false);
  }
  updateRaidHud();
}
function moveRaidImp(imp,t,age){
  imp.walkT=t;
  var spread=Math.sin(Math.min(1,t/.42)*Math.PI/2);
  var x=.5+(imp.stride-.5)*lerp(.29,.79,spread);
  if(imp.escortLane!==null)x=lerp(.5+(imp.stride-.5)*.29,imp.escortLane,Math.min(1,age/.55));
  var y=lerp(imp.kind==='boss'?.31:.27,.79,t);
  imp.lane.style.transform='translate3d('+(x*100)+'%,'+(y*100)+'%,0)';
  setActorFrame(imp.el.firstElementChild,'imp',age,imp.kind==='boss'?4:7);
}
function updateImpCopy(imp,idx){
  if(imp.el)imp.el.setAttribute('aria-label',raidEnemyName(imp.kind,idx+1)+' · '+text('impHealth',imp.hp));
}
function raidEnemyName(kind,index){
  return text(kind==='boss'?'bossName':kind==='elite'?'eliteName':index?'imp':'impName',index);
}
function updateRaidHud(){
  if(!raid)return;
  setCopy(document.getElementById('raid-wave'), 'raidWaveLabel',raid.index+1);
  var living=raidImps.filter(function(imp){return imp.el;});
  raid.remaining=living.length;
  var boss=living.find(function(imp){return imp.kind==='boss';});
  setCopy(document.getElementById('raid-left'),raid.nextAt?'raidBreak':'raidRemaining',raid.nextAt?raid.wait:living.length);
  bossHud.hidden=!boss;
  if(boss){
    setCopy(document.getElementById('boss-health-text'),'bossHealth',boss.hp);
    document.getElementById('boss-health').value=boss.hp;
  }
}
function resolveImp(imp,defeated){
  var el=imp.el,boss=imp.kind==='boss',focused=document.activeElement===el;
  if(!reducedMotion.matches){
    var sprite=el.firstElementChild.cloneNode(),at=centerOf(el);
    sprite.className='imp-afterimage '+(defeated?'banish':'lunge');
    sprite.style.width=sprite.style.height=(boss?68:34)+'px';
    imp.lane.appendChild(sprite);
    if(defeated)raidBurst(at,boss);
  }
  imp.el=null;el.remove();
  if(focused)(raidImps.find(function(other){return other.el;})?.el||document.getElementById('btn-reset-view')).focus({preventScroll:true});
  var lane=imp.lane;
  setTimeout(function(){lane.remove();},470);
}
function raidBurst(at,boss){
  var burst=document.createElement('div');burst.className='raid-burst'+(boss?' boss-burst':'');
  burst.style.left=at.x+'px';burst.style.top=at.y+'px';raidBursts.appendChild(burst);
  var ring=document.createElement('i');ring.className='raid-shockwave';burst.appendChild(ring);
  var amount=boss?38:13;
  for(var i=0;i<amount;i++){
    var coin=i%3===0,el=document.createElement('i'),angle=i*2.39996;
    var radius=(boss?125:45)*(.5+Math.random()*.5),x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;
    el.className=coin?'raid-splash-coin':'raid-spark';burst.appendChild(el);
    el.animate([
      {transform:'translate(0,0) scale(.68)',opacity:1},
      {transform:'translate('+x+'px,'+(y*.6-(coin?radius:0))+'px) scale(1)',opacity:1,offset:.46},
      {transform:'translate('+x*1.3+'px,'+(y+(boss&&coin?105:18))+'px) rotate('+(i*19)+'deg) scale(.64)',opacity:0}
    ],{duration:boss?1250:520,easing:'cubic-bezier(.2,.65,.35,1)',delay:i%6*23,fill:'both'});
  }
  setTimeout(function(){burst.remove();},boss?1400:670);
}
function attackImp(idx){
  var imp=raidImps[idx];
  if(!canPlay()||mergeInProgress||!imp?.el)return;
  var hammer=armedTool==='hammer'&&imp.kind==='boss';
  if(armedTool&&!hammer)return;
  if(!hammer&&!selected){showToast('pickDefense');return;}
  var tier=null;
  if(!hammer){
    var r=selected.r,c=selected.c,cell=board[r][c];
    if(!cell)return;
    if(cell.tier===0){showToast('rainbowOnly');return;}
    tier=cell.tier;
    if(raidHealthAfterHit(imp.kind,imp.hp,tier)===imp.hp){showToast('bossGuard');return;}
    clearSelRing();selected=null;board[r][c]=null;
    var mesh=cell.mesh;
    if(!reducedMotion.matches)flyTo(screenPoint(mesh.position),centerOf(imp.el),0,spriteImages[ITEMS[tier-1].sprite].src);
    removeFromScene(mesh);
  }else{
    shopState.inventory.hammer--;armTool(null);
  }
  imp.hp=raidHealthAfterHit(imp.kind,imp.hp,tier);
  if(!imp.hp){
    raid.defeated++;resolveImp(imp,true);playSound(imp.kind==='boss'?'bossDown':'banish');
    if(imp.kind==='boss'){
      var drops=['hammer','shuffle','rainbow'];
      raid.bossDrop=drops[Math.floor(Math.random()*drops.length)];
      shopState.inventory[raid.bossDrop]++;coins+=200;updateCoinsUI();renderTools();
      raidMessage('bossDown','victory',performance.now()+4000);shakeRaid(true);
    }else showToast('repelled');
  }else{
    imp.el.querySelector('.imp-hp').textContent=imp.hp;updateImpCopy(imp,idx);
    if(!reducedMotion.matches)imp.el.animate([{opacity:.48},{opacity:1}],{duration:240});
    playSound('hit');
    if(imp.kind==='boss'){shakeRaid(false);updateRaidHud();}
    else showToast('impHit',imp.hp);
  }
  persistRaid();
  checkRaidWave(performance.now());
}
function checkRaidWave(now){
  if(raid.nextAt)return;
  var remaining=raidImps.filter(function(imp){return imp.el;}).length;
  if(remaining){
    if(raid.remaining!==remaining)updateRaidHud();
    return;
  }
  if(raid.index<2){
    raid.nextAt=now+5000;raid.wait=5;updateRaidHud();return;
  }
  var result=raid,reward=raidReward(result.defeated);
  raid=null;raidImps=[];raidNextAt=(Date.now()-gameStartMs)/1000+150;
  raidWrapper.classList.remove('raid-active');raidFlash.className='';
  raidHud.hidden=bossHud.hidden=true;raidBannerUntil=now+4800;
  raidMessage('raidVictory','victory',raidBannerUntil);
  coins+=reward;updateCoinsUI();persistRaid();playSound('coins');
  showRaidResult(result,reward);
}
function showRaidResult(result,reward){
  setCopy(document.getElementById('raid-result-summary'),'raidSummary',result.defeated);
  var theftLine=document.getElementById('raid-result-loss'),bossLine=document.getElementById('raid-result-boss');
  theftLine.hidden=!result.stolen;bossLine.hidden=!result.bossDrop;
  if(result.stolen)setCopy(theftLine,'raidLoss',result.stolen);
  if(result.bossDrop)setCopy(bossLine,'bossLoot',result.bossDrop);
  setCopy(document.getElementById('raid-result-coins'),'raidPayout',reward);
  raidResultTimer=setTimeout(function(){
    if(run?.done)return;
    shopOverlay.classList.remove('show');
    raidResult.classList.add('show');syncGameDialog();
  },result.bossDrop&&!reducedMotion.matches?1400:420);
}
function closeRaidResult(){
  raidResult.classList.remove('show');syncGameDialog();
  if(!activeDialog())document.getElementById('btn-reset-view').focus({preventScroll:true});
}
document.getElementById('raid-result-close').addEventListener('click',closeRaidResult);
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
      if(board[r][c]&&board[r][c].mesh===obj)return {r:r,c:c};
    }
  }
  return null;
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
  if(!canPlay()||mergeInProgress||canvasPointerId!==null||e.button!==0)return;
  e.preventDefault();
  startMusic();
  canvasPointerId=e.pointerId;
  renderer.domElement.setPointerCapture(e.pointerId);
  pointerDownCoords={x:e.clientX,y:e.clientY};
  pointRay(e);pointerItem=itemUnderPointer();
  orbitDragging=false;
  orbitLastX=e.clientX; orbitLastY=e.clientY;
}

function onCanvasPointerMove(e){
  if(canvasPointerId===null){
    if(e.pointerType==='mouse'){pointRay(e);setHover(itemUnderPointer());}
    return;
  }
  if(e.pointerId!==canvasPointerId)return;
  if(Math.hypot(e.clientX-pointerDownCoords.x,e.clientY-pointerDownCoords.y)>8)
    renderer.domElement.classList.add('canvas-grabbing');
  if(pointerItem)return;
  if(!orbitDragging&&Math.hypot(e.clientX-orbitLastX,e.clientY-orbitLastY)<8)return;
  orbitDragging=true;
  var dx=e.clientX-orbitLastX, dy=e.clientY-orbitLastY;
  orbitLastX=e.clientX; orbitLastY=e.clientY;
  camTargetPhi   -= dx*0.008;
  camTargetTheta -= dy*0.008;
  camTargetTheta  = Math.max(0.15, Math.min(1.4, camTargetTheta));
}

function onCanvasPointerUp(e){
  if(e.pointerId!==canvasPointerId)return;
  var source=pointerItem,wasOrbiting=orbitDragging;
  cancelCanvasPointer();
  if(!canPlay()||mergeInProgress||wasOrbiting)return;
  var moved=Math.hypot(e.clientX-pointerDownCoords.x,e.clientY-pointerDownCoords.y);
  pointRay(e);
  var target=itemUnderPointer();
  if(e.pointerType==='mouse')setHover(target);
  if(armedTool){
    var bossTarget=document.elementFromPoint(e.clientX,e.clientY)?.closest('.imp-boss');
    if(bossTarget&&armedTool==='hammer'){
      attackImp(Number(bossTarget.dataset.imp));return;
    }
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
    var imp=drop&&drop.closest('.imp');
    if(ghost||imp){
      selected=source;
      if(ghost)serveGhost(Number(ghost.id.split('-')[1]));
      else attackImp(Number(imp.dataset.imp));
    }else if(target&&(source.r!==target.r||source.c!==target.c)){
      doMerge(source.r,source.c,target.r,target.c);
    }
    return;
  }
  if(target){onItemClick(target.r,target.c);return;}
  var tHits=raycaster.intersectObjects(tileMeshes,false);
  if(tHits.length>0)onTileClick(tHits[0].object.userData.r,tHits[0].object.userData.c);
}

function cancelCanvasPointer(){
  canvasPointerId=null;pointerItem=null;orbitDragging=false;
  renderer.domElement.classList.remove('canvas-grabbing');
  setHover(null);
}

function onCanvasWheel(e){
  e.preventDefault();
  camTargetRadius+=e.deltaY*0.01;
  camTargetRadius=Math.max(3, Math.min(14, camTargetRadius));
}

// Touch pinch-to-zoom
function onCanvasTouchStart(e){
  if(e.touches.length===2){
    cancelCanvasPointer();
    orbitTouchDist=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  }
}
function onCanvasTouchMove(e){
  if(e.touches.length===2){
    var d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
    camTargetRadius-=(d-orbitTouchDist)*0.02;
    camTargetRadius=Math.max(3,Math.min(14,camTargetRadius));
    orbitTouchDist=d;
  }
}

function onItemClick(r,c){
  var cell=board[r][c];if(!cell)return;
  if(!selected){selected={r:r,c:c};showSelRing(r,c);bounceScale(cell.mesh,1.15,0.18);return;}
  if(selected.r===r&&selected.c===c){selected=null;clearSelRing();return;}
  var sel=board[selected.r][selected.c];
  if(sel&&HauntedShop.mergeTier(sel.tier,cell.tier)!==null){doMerge(selected.r,selected.c,r,c);}
  else{selected={r:r,c:c};showSelRing(r,c);bounceScale(cell.mesh,1.12,0.18);}
}
function onTileClick(r,c){
  if(lockedCells.has(r+','+c)){showToast('tileLocked',effectiveCost(unlockCost));return;}
  if(board[r][c]){onItemClick(r,c);return;}
  clearSelRing();selected=null;placeTrayItem(r,c);
}

// ═══════════════════════════════════════════════════════════
//  RESET VIEW BUTTON
// ═══════════════════════════════════════════════════════════
function resetCamera(){
  camTargetTheta=CAM_THETA;camTargetPhi=0;camTargetRadius=defaultCameraRadius();
}

function defaultCameraRadius(){
  var half=COLS*CELL/2;
  var frustum=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  return half*Math.sin(CAM_THETA)+Math.max(half*Math.cos(CAM_THETA)/(frustum*0.81),
    half/(frustum*camera.aspect*0.9));
}

// ═══════════════════════════════════════════════════════════
//  PLACE FROM TRAY
// ═══════════════════════════════════════════════════════════
function placeTrayItem(r,c){
  if(board[r][c]||(run?.level&&run.moves===0))return;
  ensureTray();var tier=trayQueue.shift();ensureTray();
  placeItemMesh(r,c,tier,true);updateTrayUI();flashTile(r,c);saveGame();
  if(run?.level&&run.moves!==undefined){run.moves--;checkLevel(performance.now());}
}
function flashTile(r,c){
  var tile=tileMeshes[r*COLS+c];
  var orig=new THREE.Color(tileColor(tile));
  var flash=new THREE.Color(0xff8c1a);
  addTween({duration:0.35,ease:'linear',update:function(t){tile.material.color.lerpColors(flash,orig,t);}});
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
  var newTier=baseTier+1,earned=ITEMS[baseTier-1].mergeCoins,started=performance.now();
  clearSelRing();selected=null;
  var m1=a.mesh,m2=b.mesh,p1=m1.position.clone(),p2=m2.position.clone();
  board[r1][c1]=null;board[r2][c2]=null;
  addTween({duration:0.26,ease:'linear',
    update:function(t){
      if(reducedMotion.matches)return;
      m1.position.lerpVectors(p1,p2,t);
      m1.position.y+=Math.sin(t*Math.PI)*.24;
      m1.scale.setScalar(1-t*.3);m2.scale.setScalar(1-t*.17);
    },
    onDone:function(){
      removeFromScene(m1);removeFromScene(m2);
      var nm=placeItemMesh(r2,c2,newTier,false);
      bounceScale(nm,1.55,0.48);
      spawnParticles(p2.x,p2.y+.26,p2.z,0xffaf48,22);
      spawnParticles(p2.x,p2.y+.12,p2.z,0xeac4f1,9,'star_04');
      playSound('merge');
      mergeInProgress=false;
      var award=recordAction('merge',earned,newTier,started);
      showFloatLabel3D('+'+award,p2);
      showToast(a.tier===0||b.tier===0?'rainbowMerged':mode==='blitz'?'blitzMerged':'merged',baseTier,newTier,award,mode==='blitz');
      document.getElementById('btn-modes').disabled=false;
      if(run?.level)checkLevel(started);
      else if(mode==='endless')checkGameOver();
    }
  });
}

// ═══════════════════════════════════════════════════════════
//  GAME OVER
// ═══════════════════════════════════════════════════════════
function checkGameOver(){
  var empties=0;
  for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c))empties++;
  if(empties>0)return;
  var full=board.flat().filter(Boolean);
  if(full.some(function(cell){return cell.tier===0;})&&full.some(function(cell){return cell.tier>0&&cell.tier<8;}))return;
  for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++){
    var t=board[r][c]?board[r][c].tier:null;if(!t)continue;
    if(c+1<COLS&&board[r][c+1]&&board[r][c+1].tier===t)return;
    if(r+1<ROWS&&board[r+1][c]&&board[r+1][c].tier===t)return;
  }
  showModal(coins);
}

// ═══════════════════════════════════════════════════════════
//  IDLE ANIMATIONS
// ═══════════════════════════════════════════════════════════
function tickIdle(dt){
  idleT+=dt;
  itemGroup.children.forEach(function(mesh){
    var d=mesh.userData,cell=board[d.r][d.c];
    if(!cell||cell.mesh!==mesh)return;
    var motion=!reducedMotion.matches;
    d.hover=lerp(d.hover,motion&&mesh===hoveredItem?1.14:1,Math.min(1,dt*14));
    var width=(motion?d.stretch:1)*d.hover;
    mesh.scale.set(width,(2-(motion?d.stretch:1))*d.hover,width);
    mesh.position.y=BOARD_Y+(motion?d.drop+d.pop:0);
  });
  if(!reducedMotion.matches){
    if(selRing)selRing.scale.setScalar(1+Math.sin(idleT*4)*.023);
    updateEmbers(idleT);
  }
}

// ═══════════════════════════════════════════════════════════
//  RENDER LOOP
// ═══════════════════════════════════════════════════════════
function animate(now){
  requestAnimationFrame(animate);
  var dt=Math.min((now-lastTime)/1000,0.1);lastTime=now;
  if(!mode)return;

  // Smooth orbit
  camTheta  +=(camTargetTheta  -camTheta  )*0.08;
  camPhi    +=(camTargetPhi    -camPhi    )*0.08;
  camRadius +=(camTargetRadius -camRadius )*0.08;
  setCameraFromSpherical();

  var activeTweens=animQueue;animQueue=[];
  activeTweens.forEach(function(tw){if(!tw.update(dt))animQueue.push(tw);});
  tickIdle(dt);
  if(mode==='endless'){tickGhostFloat(dt);tickShelfEarnings(now);tickRaid(now);}
  else if(!run.done){
    tickGhostFloat(dt);tickChallenge(now);
    if(mode==='blitz'&&!run.done)tickRaid(now);
  }
  renderer.render(scene,camera);
}

// ═══════════════════════════════════════════════════════════
//  UI HELPERS
// ═══════════════════════════════════════════════════════════
function updateCoinsUI(){
  document.getElementById('coin-count').textContent=coins;
  if(shopOverlay.classList.contains('show')&&!run?.done)renderMetaShop();
}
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
function showOfflineModal(offlineMins,earned){
  var h=Math.floor(offlineMins/60),m=Math.floor(offlineMins%60);
  var el=document.getElementById('offline-overlay');
  setCopy(document.getElementById('offline-time'),'offlineTime',h,m);
  setCopy(document.getElementById('offline-earned'),'offlineEarned',earned);
  document.getElementById('offline-btn').onclick=function(){
    coins+=earned;updateCoinsUI();renderShopUI();saveGame();
    el.classList.remove('show');
    syncGameDialog();
    if(!activeDialog())document.getElementById('btn-reset-view').focus({preventScroll:true});
  };
  el.classList.add('show');
  syncGameDialog();
}
function showModal(finalCoins){
  setCopy(document.getElementById('modal-body'),'boardFull',finalCoins);
  document.getElementById('overlay').classList.add('show');
  syncGameDialog();
}
function hideModal(){
  document.getElementById('overlay').classList.remove('show');syncGameDialog();
}

var languageControl=document.getElementById('language-switch');
var gameDialogs=['offline-overlay','decree-overlay','overlay','challenge-overlay','raid-overlay','shop-overlay'].map(function(id){return document.getElementById(id);});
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
    else if(activeDialog()===raidResult){e.preventDefault();closeRaidResult();}
    else if(!activeDialog()&&armedTool){e.preventDefault();armTool(null);}
    else if(!activeDialog()){
      var settings=document.getElementById('game-settings');
      if(settings.open){e.preventDefault();settings.open=false;settings.querySelector('summary').focus();}
    }
    return;
  }
  if(e.key!=='Tab')return;
  var dialog=activeDialog();
  if(!dialog)return;
  var buttons=Array.from(dialog.querySelectorAll('button:not(:disabled),[tabindex="0"]')).filter(function(button){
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
  renderTools();if(shopOverlay.classList.contains('show'))renderMetaShop();
  updateDecreeCopy();
  if(mode==='endless')renderShopUI();
  renderModeStatus();
  updateLevelLabels();
  if(run)renderChallengeHud(performance.now());
  document.querySelectorAll('img[data-tier]').forEach(function(img){img.alt=itemName(Number(img.dataset.tier));});
  ghosts.forEach(function(ghost,i){updateGhostCopy(document.getElementById('ghost-'+i),ghost);});
  raidImps.forEach(updateImpCopy);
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
  function surface(maps, repeat){
    var texs=[loadShopTexture(maps.diffuse,true),loadShopTexture(maps.normal),loadShopTexture(maps.roughness)];
    texs.forEach(function(tex){tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(repeat,repeat);});
    return new THREE.MeshStandardMaterial({map:texs[0],normalMap:texs[1],roughnessMap:texs[2],
      normalScale:new THREE.Vector2(0.65,0.65),envMapIntensity:0.35});
  }
  var floor=new THREE.Mesh(new THREE.PlaneGeometry(7.45,7.45),surface(data.floor,1.5));
  floor.name='Shop floor';floor.rotation.x=-Math.PI/2;floor.position.y=-0.25;
  floor.receiveShadow=true;scene.add(floor);
  var bricks=surface(data.wall,1);
  var wallGeo=new THREE.BoxGeometry(7.5,.28,.25);
  for(var i=0;i<4;i++){
    var angle=i*Math.PI/2;
    var wall=new THREE.Mesh(wallGeo,bricks);
    wall.name='Shop wall';wall.rotation.y=angle;wall.receiveShadow=true;
    wall.position.set(-Math.sin(angle)*3.76,-.277,-Math.cos(angle)*3.76);
    scene.add(wall);
  }
  var bytes=atob(data.sky.rgba16le), halves=new Uint16Array(bytes.length/2);
  for(var j=0;j<halves.length;j++)halves[j]=bytes.charCodeAt(j*2)|(bytes.charCodeAt(j*2+1)<<8);
  var hdr=new THREE.DataTexture(halves,data.sky.width,data.sky.height,THREE.RGBAFormat,THREE.HalfFloatType);
  hdr.mapping=THREE.EquirectangularReflectionMapping;hdr.flipY=true;hdr.needsUpdate=true;
  hdr.minFilter=hdr.magFilter=THREE.LinearFilter;
  scene.environment=hdr;
}

// ═══════════════════════════════════════════════════════════
//  THREE.JS INIT
// ═══════════════════════════════════════════════════════════
function initThree(){
  var wrapper=document.getElementById('canvas-wrapper');
  var W=wrapper.clientWidth||320,H=wrapper.clientHeight||W;
  var rW=W>10?W:320,rH=H>10?H:320;
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'default'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  renderer.setSize(rW,rH,false);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x13121a,0);
  wrapper.appendChild(renderer.domElement);
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(52,rW/(rH||rW),0.1,100); // wider FOV = less tall
  camRadius=camTargetRadius=defaultCameraRadius();
  setCameraFromSpherical();
  initShopAssets();
  updateEmbers=ShopVisuals.setDressing(scene,particleMaps.spark_04);
  scene.add(new THREE.HemisphereLight(0xffe5ce,0x514652,.66));
  var key=new THREE.DirectionalLight(0xffedcd,1.6);
  key.position.set(5,10,6);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.camera.left=-8;key.shadow.camera.right=8;
  key.shadow.camera.top=8;key.shadow.camera.bottom=-8;
  key.shadow.camera.near=0.5;key.shadow.camera.far=40;
  scene.add(key);
  var pt=new THREE.PointLight(0xff995c,.94,15);pt.position.set(-3,2,2);scene.add(pt);
  var rim=new THREE.DirectionalLight(0x9c9bdf,.7);rim.name='boardRim';rim.position.set(-4,2,-5);scene.add(rim);
  var outline=new THREE.Shape(),edge=TILE_SIZE/2,cut=.063;
  outline.moveTo(-edge+cut,-edge);
  [[edge-cut,-edge],[edge,-edge+cut],[edge,edge-cut],[edge-cut,edge],
    [-edge+cut,edge],[-edge,edge-cut],[-edge,-edge+cut]].forEach(function(p){outline.lineTo(p[0],p[1]);});
  outline.closePath();
  var tileGeo=new THREE.ExtrudeGeometry(outline,{depth:.074,bevelEnabled:true,bevelSize:.022,bevelThickness:.022,bevelSegments:1});
  tileGeo.rotateX(-Math.PI/2);tileGeo.translate(0,-.096,0);
  var lockGeo=new THREE.RingGeometry(.104,.135,4);
  lockGeo.rotateX(-Math.PI/2);
  var lockMat=new THREE.MeshBasicMaterial({color:0xc09388,transparent:true,opacity:.58});
  var bx=-((COLS-1)*CELL)/2,bz=-((ROWS-1)*CELL)/2;
  for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++){
    var tile=new THREE.Mesh(tileGeo,new THREE.MeshStandardMaterial({roughness:.83,metalness:.08,envMapIntensity:.19}));
    tile.position.set(bx+c*CELL,BOARD_Y,bz+r*CELL);
    var lock=new THREE.Mesh(lockGeo,lockMat);lock.position.y=.006;tile.add(lock);
    tile.receiveShadow=true;tile.userData={type:'tile',r:r,c:c,lock:lock};
    scene.add(tile);tileMeshes.push(tile);
  }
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
  renderer.domElement.addEventListener('touchstart',  onCanvasTouchStart, {passive:true});
  renderer.domElement.addEventListener('touchmove',   onCanvasTouchMove,  {passive:true});

  new ResizeObserver(resizeBoard).observe(wrapper);

  // Reset-view button
  var rvBtn=document.getElementById('btn-reset-view');
  if(rvBtn)rvBtn.addEventListener('click',resetCamera);
}

// ═══════════════════════════════════════════════════════════
//  MODE FLOW
// ═══════════════════════════════════════════════════════════
Object.assign(GAME_COPY.en,{
  chooseMode:'Choose a mode', backModes:'Back to modes', endlessMode:'Endless', continueMode:'Continue',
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
  noActions:'No playable moves or orders left.', walletReward:n=>`+${n} coins to your wallet`,
  starsEarned:n=>`${n} of 3 stars`, replay:'Play again', blitzTitle:'Blitz',
  score:n=>`Score: ${n}`, combo:(n,s)=>`×${n} combo · ${s}s`, noCombo:'No combo',
  blitzOrder:(name,tier,n)=>`${name} wants ${itemName(tier)}. Reward: ${n} points.`,
  blitzServed:(name,tier,n)=>`${name} got their ${itemName(tier)}. +${n} points!`,
  blitzMerged:(from,to,n)=>`2 × ${itemName(from)} → ${itemName(to)}. +${n} points!`,
  blitzDone:'Blitz complete!', newBest:'NEW BEST!'
});
Object.assign(GAME_COPY.zh,{
  chooseMode:'选择模式', backModes:'返回模式选择', endlessMode:'无尽模式', continueMode:'继续',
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
  noActions:'已没有可合成或交付的物品。', walletReward:n=>`钱包 +${n} 金币`,
  starsEarned:n=>`获得 ${n}/3 星`, replay:'再来一局', blitzTitle:'限时挑战',
  score:n=>`得分：${n}`, combo:(n,s)=>`×${n} 连锁 · ${s} 秒`, noCombo:'暂无连锁',
  blitzOrder:(name,tier,n)=>`${name} 想要${itemName(tier)}，奖励 ${n} 分。`,
  blitzServed:(name,tier,n)=>`${name} 收到了${itemName(tier)}，获得 ${n} 分！`,
  blitzMerged:(from,to,n)=>`${itemName(from)} ×2 → ${itemName(to)}！获得 ${n} 分。`,
  blitzDone:'挑战结束！', newBest:'刷新纪录！'
});

var START_ITEMS=[[0,0,1],[0,2,1],[1,1,2]];
var viewIds=['mode-menu','level-menu','play-area'];
function showView(id){
  viewIds.forEach(function(view){document.getElementById(view).hidden=view!==id;});
  document.getElementById('btn-modes').hidden=id==='mode-menu';
  document.getElementById('shop-panel').hidden=mode!=='endless';
  document.getElementById('challenge-hud').hidden=!run;
  renderTools();
  updateDecreeBadge();
}
function renderModeStatus(){
  document.getElementById('endless-status').hidden=!endlessSave||endlessSave.endlessStarted===false;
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
  mode=null;run=null;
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
  if(mergeInProgress)return;
  if(mode==='endless'){
    endlessPending=pendingCoins;saveGame();
  }
  mode=null;run=null;
  resetRaid(120);
  armTool(null);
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
  armedTool=null;
  document.getElementById('btn-modes').disabled=false;
  // Let existing particle tweens finish and release their GPU resources.
  animQueue=animQueue.filter(function(tween){return tween.particles;});
  lockedCells=new Set();decree=null;decreeDateKey='';
  ghostSpawnCount=0;vipActive=false;
  resetRaid(mode==='blitz'?15:120);
  document.getElementById('toast-container').replaceChildren();
}
function enterBoard(){
  showView('play-area');resizeBoard();resetCamera();
  camRadius=camTargetRadius;camTheta=camTargetTheta;camPhi=camTargetPhi;setCameraFromSpherical();
  updateTileLockedVisuals();updateTrayUI();
  ghosts=Array.from({length:NUM_GHOSTS},function(_,i){return makeGhost(i);});
  renderGhosts();
  document.getElementById('btn-modes').focus({preventScroll:true});
}
function putItems(items){
  items.forEach(function([r,c,tier]){placeItemMesh(r,c,tier,false);});
}
function startEndless(restart){
  var data=restart===true?null:endlessSave;
  mode='endless';run=null;resetBoard();
  lastTickMs=0;pendingCoins=data?endlessPending:0;
  if(data)restoreEndless(data);
  else{
    shelfSize=4;unlockCost=50;shelfExpandCost=100;shelf=Array(shelfSize).fill(null);
    lockedCells=new Set(LOCKED_CELLS.map(function(cell){return cell.join(',');}));
    putItems(START_ITEMS);
  }
  enterBoard();updateCoinsUI();renderShopUI();
  if(!decree||decreeDateKey!==todayKey())showDecreeModal(null);
  if(data?.lastSeen){
    var mins=(Date.now()-data.lastSeen)/60000,earned=Math.floor(shelfEarningsPerMin()*Math.min(mins,480));
    if(mins>=1&&earned>0){showOfflineModal(mins,earned);return;}
  }
  saveGame();
}
function addWalletReward(amount){
  coins+=amount;updateCoinsUI();
}

var shopOverlay=document.getElementById('shop-overlay'),shopTab='cursor',shopReturnFocus,shopNotice;
var shopTabs=document.getElementById('shop-tabs'),shopGoods=document.getElementById('shop-goods');
var powerTools=document.getElementById('power-tools'),shopEntry=document.getElementById('open-shop');
var shopClose=document.getElementById('close-shop'),toolButtons={};
var shopTabKeys={cursor:'shopCursor',board:'shopBoard',ghosts:'shopGhosts',pieces:'shopPieces',items:'shopItems'};
function shopName(id){return text('shopNames')[id];}
function getTotalStars(){return HauntedShop.totalStars(challengeProgress.levels.stars);}
function openMetaShop(){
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
    var offer=HauntedShop.offer(shopState,item,coins,stars),owned=shopState.owned.includes(item.id);
    var row=document.createElement('div');row.className='shop-good';row.dataset.product=item.id;
    var preview=document.createElement('span');preview.className='shop-preview';preview.innerHTML=HauntedShop.icon(item.icon);
    var info=document.createElement('div');info.className='shop-good-info';
    var name=document.createElement('strong');name.textContent=shopName(item.id);info.appendChild(name);
    var details=document.createElement('span');details.className='shop-good-details';
    if(item.category==='items')details.textContent=text('toolDesc')[item.id];
    else if(item.stars)details.textContent=text('shopRequire',item.stars);
    if(details.textContent)info.appendChild(details);
    var status=document.createElement('span');status.className='shop-good-status';
    status.textContent=text('shopPrice',item.price);
    if(item.category==='items')status.textContent+=' · '+text('shopStock',shopState.inventory[item.id]);
    else if(owned)status.textContent+=' · '+text('shopOwn');
    info.appendChild(status);
    var action=document.createElement('button');action.type='button';action.dataset.offer=item.id;
    action.className='btn btn-ghost btn-sm';action.textContent=text(offer);
    action.setAttribute('aria-label',text(offer)+': '+shopName(item.id));
    var available=offer==='shopBuy'||offer==='shopEquip';
    action.disabled=!available;
    action.addEventListener('click',function(){action.focus({preventScroll:true});buyOrEquip(item,true);});
    row.append(preview,info,action);shopGoods.appendChild(row);
  });
  if(focusId){
    var next=shopGoods.querySelector('[data-offer="'+focusId+'"]:not(:disabled)');
    (next||document.getElementById('shop-tab-'+shopTab)).focus({preventScroll:true});
  }
}
function buyOrEquip(item,inShop){
  var offer=HauntedShop.offer(shopState,item,coins,getTotalStars()),name=shopName(item.id);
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
  }else{
    if(!inShop)showToast(offer);
    return;
  }
  if(inShop)shopNotice=notice;
  updateCoinsUI();persistGame();renderTools();
  if(!inShop)showToast(notice[0],name,...notice.slice(2));
}
function dressGhost(icon){
  icon.querySelector('.ghost-outfit')?.remove();
  var skin=shopState.equipped.ghosts;
  if(skin==='plain')return;
  var ornament=document.createElement('span');ornament.className='ghost-outfit';
  ornament.innerHTML=HauntedShop.icon(HauntedShop.byId[skin].icon);icon.appendChild(ornament);
}
function applyEquippedSkins(){
  var root=document.documentElement,skins=shopState.equipped;
  root.style.setProperty('--equipped-cursor',HauntedShop.cursor(skins.cursor));
  root.dataset.boardSkin=skins.board;root.dataset.pieceSkin=skins.pieces;root.dataset.ghostOutfit=skins.ghosts;
  if(!renderer)return;
  updateTileLockedVisuals();
  scene.getObjectByName('boardRim').color.setHex({violet:0x9c9bdf,blood:0xff657b,gold:0xffba68,green:0x82ddab}[skins.board]);
  itemGroup.children.forEach(function(mesh){
    var data=mesh.userData;
    if(data.tier!==0)mesh.material=pieceMaterial(data.baseMaterial);
  });
  document.querySelectorAll('.ghost-icon').forEach(dressGhost);
}

HauntedShop.catalog.items.forEach(function(item){
  var btn=document.createElement('button');
  btn.type='button';btn.className='btn btn-ghost tool-btn';btn.dataset.tool=item.id;
  btn.innerHTML=HauntedShop.icon(item.icon)+'<span class="tool-count" aria-hidden="true"></span>'+
    '<span class="tool-price" aria-hidden="true">'+uiIcon('icon_circle')+item.price+'</span>';
  btn.addEventListener('click',function(){activateTool(item);});
  toolButtons[item.id]=btn;powerTools.appendChild(btn);
});
function toolFits(id){
  return id==='time'?mode==='blitz':id==='moves'?mode==='levels'&&run?.moves!==undefined:!!mode;
}
function renderTools(){
  HauntedShop.catalog.items.forEach(function(item){
    var id=item.id,count=shopState.inventory[id],btn=toolButtons[id],armed=armedTool===id;
    btn.hidden=!toolFits(id);btn.disabled=!!run?.done;
    var label=armed?text('toolCancel',shopName(id)):count?text('toolUse',shopName(id),count):text('toolBuy',shopName(id),item.price);
    btn.setAttribute('aria-label',label);btn.title=label;
    btn.querySelector('.tool-count').textContent=count;
    btn.querySelector('.tool-price').hidden=!!count;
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
  if(!shopState.inventory[id]){
    if(armedTool)armTool(null);
    buyOrEquip(item,false);return;
  }
  if(id==='hammer'||id==='rainbow'){
    if(armedTool===id){armTool(null);return;}
    clearSelRing();selected=null;armTool(id);showToast(id+'Aim');return;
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
    board[r][c]=null;removeFromScene(cell.mesh);
  }else{
    if(cell||lockedCells.has(r+','+c)){showToast('rainbowAim');return;}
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
  shopState.inventory[id]--;armTool(null);
  if(mode==='endless')saveGame();else persistGame();
  playSound(id==='hammer'?'hit':'merge');showToast(id+'Done');
  if(run)renderChallengeHud(performance.now());
  if(run?.level)checkLevel(performance.now());
}

var goalKeys={earn:'earnGoal',serve:'serveGoal',make:'makeGoal'};
function goalCopy(goal){return text(goalKeys[goal[0]],goal[1],goal[2]);}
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
function showLevelBrief(id){
  if(id<1||id>challengeProgress.levels.unlocked)return;
  var level=LEVELS[id-1];
  showChallengeDialog('level',[id],function(body){
    copyLine(body,'mission').className='mission-label';
    var list=document.createElement('ul');
    level.goals.forEach(function(goal){
      var li=document.createElement('li');
      setCopy(li,goalKeys[goal[0]],goal[1],goal[2]);list.appendChild(li);
    });
    body.appendChild(list);
    copyLine(body,level.moves?'movesLeft':'seconds',level.moves||level.seconds);
  },[['launch',function(){startChallenge(id);}],['backLevels',showLevels]]);
}

function startChallenge(id){
  var level=id?LEVELS[id-1]:null;
  mode=level?'levels':'blitz';resetBoard();
  run=level?{level:id,moves:level.moves,earned:0,served:0,made:{}}:{score:0,lastMerge:-Infinity,multiplier:0,tick:11};
  run.seconds=level?level.seconds:BLITZ_SECONDS;
  putItems(START_ITEMS);
  if(id===1)trayQueue=[1,2,2,3];
  if(id>=11)putItems(id>=16?[[2,0,4],[2,1,4],[2,2,3],[2,3,3],[2,4,4],[2,5,2]]:
    [[2,0,3],[2,1,3],[2,2,3],[2,3,4],[2,4,2],[2,5,2]]);
  enterBoard();
  var now=performance.now();run.deadline=run.seconds?now+run.seconds*1000:Infinity;
  renderChallengeHud(now);
}

function canPlay(){
  if(!mode||run?.done)return false;
  if(run&&performance.now()>=run.deadline){tickChallenge(performance.now());return false;}
  return true;
}
function recordAction(action,earned,tier,now){
  if(mode==='endless'){coins+=earned;updateCoinsUI();saveGame();return earned;}
  if(run.level){
    run.earned+=earned;
    if(action==='serve')run.served++;
    else run.made[tier]=(run.made[tier]||0)+1;
    return earned;
  }
  if(action==='merge')return blitzMerge(run,earned,now);
  run.score+=earned*10;return earned*10;
}
function updateText(id,value){
  var el=document.getElementById(id);
  if(el.textContent!==value)el.textContent=value;
  return el;
}
function renderChallengeHud(now){
  var level=run.level?LEVELS[run.level-1]:null;
  var remaining=Math.max(0,run.deadline-now),seconds=Math.ceil(remaining/1000);
  var hud=document.getElementById('challenge-hud');
  hud.classList.toggle('clock-urgent',mode==='blitz'&&seconds<=10);
  updateText('challenge-title',level?text('level',run.level):text('blitzTitle'));
  updateText('challenge-limit',run.seconds?text('seconds',seconds):text('movesLeft',run.moves));
  var timeBar=document.getElementById('challenge-time');timeBar.hidden=!run.seconds;
  if(run.seconds){timeBar.max=run.seconds*1000;timeBar.value=remaining;}
  var goals=document.getElementById('challenge-goals');
  goals.hidden=!level;
  if(level){
    var copy=level.goals.map(function(goal){
      return goalCopy(goal)+' · '+text('progressCount',Math.min(goal[1],goalProgress(goal,run)),goal[1]);
    });
    if(goals.dataset.summary!==copy.join('|')){
      goals.dataset.summary=copy.join('|');
      goals.replaceChildren(...copy.map(function(line){
        var span=document.createElement('span');span.textContent=line;return span;
      }));
    }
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
  if(run.done)return;
  renderChallengeHud(now);
  if(mode==='blitz'){
    var seconds=Math.ceil((run.deadline-now)/1000);
    if(seconds>0&&seconds<=10&&seconds<run.tick){run.tick=seconds;playSound('tick');}
  }
  if(now>=run.deadline&&!mergeInProgress){
    if(run.level)finishLevel(0,'timeOut');
    else finishBlitz();
  }
}
function hasLevelAction(){
  var counts=Array(9).fill(0);
  for(var row of board)for(var cell of row)if(cell)counts[cell.tier]++;
  return counts.slice(1,8).some(function(n){return n>1||(counts[0]&&n>0);})||
    ghosts.some(function(g){return g.state==='waiting'||counts[g.tier]>0;});
}
function checkLevel(now){
  if(run.done)return;
  if(now>=run.deadline){tickChallenge(now);return;}
  var level=LEVELS[run.level-1],remaining=run.seconds?Math.max(0,run.deadline-now):run.moves;
  renderChallengeHud(performance.now());
  if(levelComplete(level.goals,run))finishLevel(levelStars(remaining,run.seconds?run.seconds*1000:level.moves));
  else if((run.moves===0||board.every(function(row){return row.every(Boolean);}))&&!hasLevelAction())
    finishLevel(0,run.moves===0?'movesOut':'noActions');
}
function finishLevel(stars,reason){
  var id=run.level,level=LEVELS[id-1];run.done=true;
  if(stars){
    var progress=challengeProgress.levels;
    progress.stars[id]=Math.max(progress.stars[id]||0,stars);
    progress.unlocked=Math.max(progress.unlocked,Math.min(LEVELS.length,id+1));
    addWalletReward(level.reward);persistGame();playSound('coins');
  }
  var actions=[];
  if(stars&&id<LEVELS.length)actions.push(['nextLevel',function(){showLevelBrief(id+1);}]);
  actions.push([stars?'replay':'retryLevel',function(){showLevelBrief(id);}]);
  actions.push(['backLevels',function(){mode=null;run=null;showLevels();}]);
  showChallengeDialog(stars?'levelWon':'levelLost',[],function(body){
    if(!stars){copyLine(body,reason);return;}
    body.insertAdjacentHTML('beforeend',starMarkup(stars));
    copyLine(body,'starsEarned',stars);
    copyLine(body,'walletReward',level.reward).className='result-highlight';
    if(id===LEVELS.length)copyLine(body,'allLevels');
  },actions);
}
function finishBlitz(){
  run.done=true;
  resetRaid(15);
  var payout=HauntedShop.blitzPayout(run.score,challengeProgress.blitzBest);
  if(payout.bonus)challengeProgress.blitzBest=run.score;
  addWalletReward(payout.total);persistGame();
  if(payout.total)playSound('coins');
  showChallengeDialog('blitzDone',[],function(body){
    copyLine(body,'score',run.score).className='result-score';
    copyLine(body,'bestScore',challengeProgress.blitzBest);
    if(payout.bonus)copyLine(body,'newBest').className='result-highlight';
    copyLine(body,'blitzConversion',payout.base);
    if(payout.bonus)copyLine(body,'blitzRecordCoins',payout.bonus);
    copyLine(body,'walletReward',payout.total).className='result-highlight';
  },[['replay',function(){startChallenge(0);}],['backModes',backToModes]]);
}

Object.assign(GAME_COPY.en,{
  gameSettings:'Settings',screenShake:'Screen shake',raidBanner:'Night raid incoming!',raidWaveLabel:n=>`Wave ${n} / 3`,
  raidRemaining:n=>`${n} ${n===1?'enemy':'enemies'} left`,raidBreak:n=>`Next wave in ${n}s`,
  impName:'Imp',eliteName:'Horned Elite',bossName:'The Hollow King',bossIncoming:'BOSS INCOMING!',
  bossHealth:n=>`${n} / 8 HP`,bossHealthLabel:'Boss health',
  bossGuard:'The Hollow King needs a tier 4+ piece or a hammer.',
  raidStolen:(kind,n)=>`${raidEnemyName(kind)} reached the shop and stole ${n} coins!`,
  bossDown:'The Hollow King is defeated!',raidVictory:'Invasion repelled!',raidContinue:'Continue',
  raidSummary:n=>`${n} ${n===1?'enemy':'enemies'} defeated`,
  raidLoss:n=>`Coins stolen: −${n}`,raidPayout:n=>`Raid reward: +${n} coins`,
  bossLoot:id=>`Boss bounty: +200 coins and ${shopName(id)} ×1`
});
Object.assign(GAME_COPY.zh,{
  gameSettings:'设置',screenShake:'屏幕震动',raidBanner:'夜袭即将来临！',raidWaveLabel:n=>`第 ${n} 波 / 共 3 波`,
  raidRemaining:n=>`剩余 ${n} 只怪物`,raidBreak:n=>`下一波还有 ${n} 秒`,
  impName:'小鬼',eliteName:'长角精英',bossName:'空洞之王',bossIncoming:'BOSS 来袭！',
  bossHealth:n=>`${n} / 8 生命`,bossHealthLabel:'Boss 生命值',
  bossGuard:'需要用四级以上棋子或锤子攻击空洞之王。',
  raidStolen:(kind,n)=>`${raidEnemyName(kind)}闯进商店，偷走了 ${n} 金币！`,
  bossDown:'空洞之王已被击败！',raidVictory:'入侵已击退！',raidContinue:'继续',
  raidSummary:n=>`击败 ${n} 只怪物`,
  raidLoss:n=>`被偷金币：−${n}`,raidPayout:n=>`夜袭奖励：+${n} 金币`,
  bossLoot:id=>`Boss 悬赏：+200 金币和 ${shopName(id)} ×1`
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
    await initSprites();
    initThree();
    applyEquippedSkins();
    document.querySelectorAll('.mode-card').forEach(function(btn){btn.disabled=false;});
    requestAnimationFrame(function(t){lastTime=t;animate(t);});
  }catch(e){
    console.error('Game init failed:',e);
    showView('play-area');
    showFallback();
  }
}

window.addEventListener('beforeunload',saveGame);

if(document.readyState==='complete'){startGame();}
else{window.addEventListener('load',startGame);}

document.getElementById('btn-restart').addEventListener('click',function(){hideModal();startEndless(true);});
document.getElementById('mode-endless').addEventListener('click',function(){startEndless(false);});
document.getElementById('mode-levels').addEventListener('click',showLevels);
document.getElementById('mode-blitz').addEventListener('click',function(){startChallenge(0);});
document.getElementById('btn-modes').addEventListener('click',backToModes);
applyPageCopy();
