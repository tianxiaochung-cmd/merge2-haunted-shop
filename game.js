/**
 * Merge-2 Haunted Shop  –  game.js
 * Step 6: orbit camera, compact layout, VIP ghosts, Daily Decree, Night Raids
 * Three.js r148 UMD global (vendor/three.min.js)
 */

// ═══════════════════════════════════════════════════════════
//  DATA
// ═══════════════════════════════════════════════════════════
var ITEMS = [
  { tier:1, name:'蜡烛',     sprite:'candle',          color:0x6b5a38, mergeCoins:10,  orderReward:15   },
  { tier:2, name:'南瓜',     sprite:'pumpkin',         color:0x8b4500, mergeCoins:20,  orderReward:30   },
  { tier:3, name:'蝙蝠糖',   sprite:'bat-candy',       color:0x5b2f8e, mergeCoins:40,  orderReward:60   },
  { tier:4, name:'幽灵饼干', sprite:'ghost-cookie',    color:0x2b5a8e, mergeCoins:80,  orderReward:120  },
  { tier:5, name:'女巫药水', sprite:'witch-potion',     color:0x2b7a3e, mergeCoins:160, orderReward:240  },
  { tier:6, name:'闹鬼灯笼', sprite:'haunted-lantern',  color:0x8e2b2b, mergeCoins:320, orderReward:480  },
  { tier:7, name:'骷髅蛋糕', sprite:'skull-cake',       color:0x3a3a3a, mergeCoins:640, orderReward:960  },
  { tier:8, name:'金南瓜',   sprite:'golden-pumpkin',  color:0xd4a000, mergeCoins:0,   orderReward:1500 },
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
  serve:'rpg/metalClick.ogg', warning:'rpg/creak2.ogg', hit:'rpg/metalLatch.ogg'
};
var muted=false, backgroundMusic;
var playingSounds=new Set();
try{muted=localStorage.getItem('haunted-shop-muted')==='1';}catch(e){}

function playSound(name){
  if(muted)return;
  var clip=new Audio(ASSETS+'kenney-audio/'+audioClips[name]);
  clip.volume=name==='click'?0.25:0.52;
  playingSounds.add(clip);
  function remove(){playingSounds.delete(clip);}
  clip.addEventListener('ended',remove,{once:true});
  clip.play().catch(remove);
}

function startMusic(){
  if(muted)return;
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
  if(backgroundMusic)backgroundMusic.pause();
  playingSounds.forEach(function(clip){clip.pause();});playingSounds.clear();
});
document.addEventListener('click',function(e){
  if(e.target.closest('#mute-control'))return;
  startMusic();
  if(e.target.closest('button'))playSound('click');
});

// Daily Decree definitions
var DECREES = [
  { id:'harvest',     label:'丰收令', icon:'star',                 desc:'货架收益 +25%' },
  { id:'hospitality', label:'厚待令', icon:'icon_outline_circle',  desc:'订单奖励 +20%' },
  { id:'expansion',   label:'开拓令', icon:'icon_outline_square',  desc:'解锁/扩格费用 -30%' },
  { id:'rush',        label:'急行令', icon:'arrow_decorative_e_small', desc:'新幽灵出现间隔 -20%' },
];

// ═══════════════════════════════════════════════════════════
//  BOARD CONSTANTS
// ═══════════════════════════════════════════════════════════
var COLS        = 6;
var ROWS        = 6;
var CELL        = 1.0;          // slightly tighter grid
var TILE_SIZE   = CELL - 0.08;
var ITEM_H_BASE = 0.20;
var ITEM_H_STEP = 0.07;
var BOARD_Y     = 0;
var CAM_THETA   = 0.52;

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
var raidWave        = 0;
var raidImps        = [];    // [{hp, el, x (0-1 fraction), walkT}]
var raidActive      = false;
var raidTimer       = 0;     // seconds since game start
var raidNextAt      = 120;   // first raid at 120s
var raidWarned      = false;
var gameStartMs     = 0;

function newBoard(){
  var b=[];
  for(var r=0;r<ROWS;r++){b.push([]);for(var c=0;c<COLS;c++)b[r].push(null);}
  return b;
}

// ═══════════════════════════════════════════════════════════
//  SAVE / LOAD
// ═══════════════════════════════════════════════════════════
function saveGame(){
  try{
    var boardData=[];
    for(var r=0;r<ROWS;r++) for(var c=0;c<COLS;c++)
      if(board[r][c]) boardData.push({r:r,c:c,tier:board[r][c].tier});
    var data={
      coins:coins, board:boardData,
      shelf:shelf.map(function(s){return s?s.tier:null;}),
      shelfSize:shelfSize, unlockCost:unlockCost, shelfExpandCost:shelfExpandCost,
      lockedCells:Array.from(lockedCells),
      lastSeen:Date.now(),
      decree:decree, decreeDateKey:decreeDateKey,
      raidWave:raidWave,
    };
    localStorage.setItem(SAVE_KEY,JSON.stringify(data));
  }catch(e){}
}

function loadGame(){
  try{
    var raw=localStorage.getItem(SAVE_KEY);
    if(!raw) return {ok:false,lastSeen:0};
    var data=JSON.parse(raw);
    if(typeof data.coins!=='number') return {ok:false,lastSeen:0};
    coins=data.coins;
    shelfSize=data.shelfSize||4;
    unlockCost=data.unlockCost||50;
    shelfExpandCost=data.shelfExpandCost||100;
    lockedCells=new Set(data.lockedCells||[]);
    decree=data.decree||null;
    decreeDateKey=data.decreeDateKey||'';
    raidWave=data.raidWave||0;
    shelf=[];
    var savedShelf=data.shelf||[];
    for(var i=0;i<shelfSize;i++){var t=savedShelf[i];shelf.push(t?{tier:t}:null);}
    board=newBoard();
    var bd=data.board||[];
    for(var i=0;i<bd.length;i++){
      var cell=bd[i];
      if(cell.r>=0&&cell.r<ROWS&&cell.c>=0&&cell.c<COLS&&cell.tier>=1&&cell.tier<=8)
        placeItemMesh(cell.r,cell.c,cell.tier,false);
    }
    return {ok:true,lastSeen:data.lastSeen||0};
  }catch(e){return {ok:false,lastSeen:0};}
}

function clearSave(){try{localStorage.removeItem(SAVE_KEY);}catch(e){}}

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
    btn.innerHTML='<span class="decree-label">'+uiIcon(d.icon)+d.label+'</span><span class="decree-desc">'+d.desc+'</span>';
    btn.addEventListener('click',function(){
      decree=d.id;
      decreeDateKey=todayKey();
      ov.classList.remove('show');
      document.getElementById('app').inert=false;
      updateDecreeBadge();
      renderGhosts();renderShopUI();
      saveGame();
      if(onPick) onPick();
      document.getElementById('btn-reset-view').focus({preventScroll:true});
    });
    cardsEl.appendChild(btn);
  });
  ov.classList.add('show');
  document.getElementById('app').inert=true;
  cardsEl.firstElementChild.focus({preventScroll:true});
}

function updateDecreeBadge(){
  var badge=document.getElementById('decree-badge');
  if(!badge) return;
  if(decree){
    var d=DECREES.filter(function(x){return x.id===decree;})[0];
    badge.innerHTML=d?uiIcon(d.icon)+d.label:'';
    badge.title=d?d.desc:'';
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
function itemH(tier){return ITEM_H_BASE+(tier-1)*ITEM_H_STEP;}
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
  addTween({duration:duration,ease:'out',update:function(t){
    mesh.scale.setScalar(t<0.5?lerp(1,peak,t*2):lerp(peak,1,(t-0.5)*2));
  }});
}

// ═══════════════════════════════════════════════════════════
//  LOCAL SPRITES
// ═══════════════════════════════════════════════════════════
var spriteImages={}, spriteTextures={}, actorFrames={};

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
  return '<img class="sprite" src="'+spriteImages[def.sprite].src+'" alt="'+def.name+'">';
}
function uiIcon(name){
  return '<img class="ui-icon" src="'+UI_ICONS+name+'.png" alt="">';
}
function spriteTexture(name){
  if(spriteTextures[name])return spriteTextures[name];
  var tex=new THREE.Texture(spriteImages[name]);
  tex.magFilter=tex.minFilter=THREE.NearestFilter;
  tex.generateMipmaps=false;tex.encoding=THREE.sRGBEncoding;tex.needsUpdate=true;
  return (spriteTextures[name]=tex);
}

// ═══════════════════════════════════════════════════════════
//  ITEM MESH
// ═══════════════════════════════════════════════════════════
function createItemMesh(tier){
  var def=ITEMS[tier-1],h=itemH(tier),s=TILE_SIZE*0.74;
  var mesh=new THREE.Mesh(
    new THREE.BoxGeometry(s,h,s),
    new THREE.MeshStandardMaterial({color:def.color,roughness:0.4,metalness:0.3,
      emissive:def.color,emissiveIntensity:0.12+tier*0.04})
  );
  mesh.castShadow=true;
  var face=new THREE.Mesh(
    new THREE.PlaneGeometry(s*1.02,s*1.02),
    new THREE.MeshBasicMaterial({map:spriteTexture(def.sprite),transparent:true,alphaTest:0.08,toneMapped:false})
  );
  face.rotation.x=-Math.PI/2;face.position.y=h/2+0.003;mesh.add(face);
  if(tier>=4){
    var ring=new THREE.Mesh(
      new THREE.TorusGeometry(s*0.56,0.015,8,32),
      new THREE.MeshBasicMaterial({color:0xffd700,transparent:true,opacity:0.5})
    );
    ring.rotation.x=Math.PI/2;ring.position.y=h/2+0.012;mesh.add(ring);
  }
  mesh.userData={type:'item',tier:tier};
  return mesh;
}

function placeItemMesh(r,c,tier,animate){
  if(animate===undefined)animate=true;
  var mesh=createItemMesh(tier);
  var pos=cellPos(r,c),targetY=pos.y+itemH(tier)/2;
  mesh.position.set(pos.x,animate?pos.y+6:targetY,pos.z);
  mesh.userData.r=r;mesh.userData.c=c;
  itemGroup.add(mesh);board[r][c]={tier:tier,mesh:mesh};
  if(animate){
    addTween({duration:0.45,ease:'bounce',update:function(t){
      mesh.position.y=lerp(pos.y+6,targetY,t);
      mesh.scale.setScalar(lerp(0.5,1,t));
    }});
  }
  return mesh;
}
function removeFromScene(mesh){itemGroup.remove(mesh);}

// ═══════════════════════════════════════════════════════════
//  LOCKED TILE VISUALS
// ═══════════════════════════════════════════════════════════
function updateTileLockedVisuals(){
  tileMeshes.forEach(function(tile){
    var key=tile.userData.r+','+tile.userData.c;
    tile.material.color.set(lockedCells.has(key)?0x1a0a2e:0x2c1c55);
    tile.material.emissiveIntensity=lockedCells.has(key)?0.05:0;
  });
}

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
  selRing.position.set(pos.x,pos.y+itemH(cell.tier)+0.02,pos.z);
  scene.add(selRing);
}
function clearSelRing(){if(selRing){scene.remove(selRing);selRing=null;}}

// ═══════════════════════════════════════════════════════════
//  PARTICLES
// ═══════════════════════════════════════════════════════════
function spawnParticles(wx,wy,wz,color,count,sprite){
  color=color||0xffd700; count=count||20;
  var pos=new Float32Array(count*3),vel=[];
  for(var i=0;i<count;i++){
    pos[i*3]=wx;pos[i*3+1]=wy;pos[i*3+2]=wz;
    var a=(i/count)*Math.PI*2+Math.random()*0.4,sp=2.4+Math.random()*4.2;
    vel.push({x:Math.cos(a)*sp,y:2.4+Math.random()*3,z:Math.sin(a)*sp});
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  var mat=new THREE.PointsMaterial({color:color,map:particleMaps[sprite||'spark_04'],
    size:0.33,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  var pts=new THREE.Points(geo,mat);pts.frustumCulled=false;scene.add(pts);
  var el=0;
  animQueue.push({update:function(dt){
    el+=dt;var t=el/0.9;
    var pa=geo.attributes.position.array;
    for(var i=0;i<count;i++){pa[i*3]+=vel[i].x*dt;pa[i*3+1]+=(vel[i].y-t*4)*dt;pa[i*3+2]+=vel[i].z*dt;}
    geo.attributes.position.needsUpdate=true;
    mat.opacity=Math.max(0,1-t);
    if(el>=0.9){scene.remove(pts);geo.dispose();mat.dispose();return true;}return false;
  }});
}

function spawnCoinFly(fromWorldPos,toEl){
  if(!toEl)return;
  var toRect=toEl.getBoundingClientRect();
  var toX=toRect.left+toRect.width/2,toY=toRect.top+toRect.height/2;
  var fromV=fromWorldPos.clone().project(camera);
  var rect=renderer.domElement.getBoundingClientRect();
  var fromX=(fromV.x*0.5+0.5)*rect.width+rect.left;
  var fromY=(-fromV.y*0.5+0.5)*rect.height+rect.top;
  for(var i=0;i<8;i++){
    (function(delay){
      var el=document.createElement('div');
      el.className='coin-fly';
      el.style.left=fromX+'px';el.style.top=fromY+'px';
      document.body.appendChild(el);
      setTimeout(function(){
        el.style.transition='left 0.55s cubic-bezier(0.4,0,0.2,1),top 0.55s cubic-bezier(0.4,0,0.2,1),opacity 0.2s 0.4s';
        el.style.left=toX+'px';el.style.top=toY+'px';el.style.opacity='0';
      },delay);
      setTimeout(function(){el.remove();},delay+800);
    })(i*40);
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
  var isVIP = !vipActive && ghostSpawnCount % 5 === 0 && Math.random() < 0.25;
  if(isVIP) vipActive = true;
  var base = {
    slot:slot, state:'active',
    name:GHOST_NAMES[Math.floor(Math.random()*GHOST_NAMES.length)],
    phase:Math.random()*Math.PI*2,
    isVIP:isVIP,
    vipTimer: isVIP ? 45 : 0,
  };
  base.tier = isVIP ? weightedRandom(VIP_WEIGHTS) : weightedRandom(ORDER_WEIGHTS);
  if(isVIP) base.name = '贵宾 '+base.name;
  return base;
}

function renderGhosts(){
  var container=document.getElementById('ghost-container');
  container.innerHTML='';
  ghosts.forEach(function(g,i){
    var card=document.createElement('button');
    card.type='button';
    var cls='ghost-card'+(g.state==='waiting'?' ghost-waiting':'')+(g.isVIP&&g.state==='active'?' ghost-vip':'');
    card.className=cls; card.id='ghost-'+i;
    if(g.state==='active'){
      var rew=g.isVIP?Math.floor(orderReward(g.tier)*2.5):orderReward(g.tier);
      var countdown = g.isVIP ? ' <span class="vip-timer" id="vip-timer-'+i+'">'+Math.ceil(g.vipTimer)+'s</span>' : '';
      card.innerHTML=
        '<span class="ghost-icon" id="ghost-icon-'+i+'">'+actorMarkup('customer')+
          (g.isVIP?'<img class="vip-crown" src="'+ASSETS+'fallback/crown.svg" alt="">':'')+'</span>'+
        '<div class="ghost-name">'+g.name+countdown+'</div>'+
        '<div class="ghost-order">'+
          '<span class="ghost-want">'+itemSprite(ITEMS[g.tier-1])+'</span>'+
          '<span class="ghost-reward">+'+rew+' '+uiIcon('icon_circle')+'</span>'+
        '</div>';
    } else {
      card.disabled=true;
      card.innerHTML=
        '<span class="ghost-icon" id="ghost-icon-'+i+'">'+actorMarkup('customer')+'</span>'+
        '<div class="ghost-name">等待中…</div>'+
        '<div class="ghost-order">&nbsp;</div>';
    }
    card.addEventListener('click',function(){serveGhost(i);});
    container.appendChild(card);
  });
}

function tickGhostFloat(dt){
  ghostT+=dt;
  ghosts.forEach(function(g,i){
    var icon=document.getElementById('ghost-icon-'+i);
    if(!icon||g.state==='waiting')return;
    setActorFrame(icon.firstElementChild,'customer',ghostT+g.phase,6);
    if(!icon.dataset.hopping&&!reducedMotion.matches) icon.style.transform='translateY('+(Math.sin(ghostT*2.5+g.phase)*3)+'px)';
    // VIP countdown
    if(g.isVIP&&g.state==='active'){
      g.vipTimer-=dt;
      var timerEl=document.getElementById('vip-timer-'+i);
      if(timerEl) timerEl.textContent=Math.max(0,Math.ceil(g.vipTimer))+'s';
      if(g.vipTimer<=0){
        // VIP leaves
        vipActive=false;
        g.state='waiting';
        renderGhosts();
        showToast('贵宾离开了！下次要快点！');
        setTimeout(function(){
          ghosts[i]=makeGhost(i);renderGhosts();
          var nc=document.getElementById('ghost-'+i);
          if(nc){nc.classList.add('ghost-fly-in');setTimeout(function(){nc.classList.remove('ghost-fly-in');},600);}
        }, Math.round(900 * decreeMult('ghostspd')));
      }
    }
  });
}

function ghostHop(slot){
  if(reducedMotion.matches)return;
  var icon=document.getElementById('ghost-icon-'+slot);if(!icon)return;
  icon.dataset.hopping='1';
  icon.style.transition='transform 0.14s ease-out';
  icon.style.transform='translateY(-16px) scale(1.35)';
  setTimeout(function(){
    icon.style.transform='translateY(4px) scale(0.95)';
    setTimeout(function(){
      icon.style.transform='translateY(0) scale(1)';
      setTimeout(function(){icon.style.transition='';delete icon.dataset.hopping;},150);
    },120);
  },160);
}

// ═══════════════════════════════════════════════════════════
//  SERVE GHOST
// ═══════════════════════════════════════════════════════════
function serveGhost(slot){
  var ghost=ghosts[slot];
  if(!ghost||ghost.state!=='active')return;
  if(!selected){showToast('请先选中要交付的物品。');return;}
  var r=selected.r,c=selected.c,cell=board[r][c];if(!cell)return;
  if(cell.tier!==ghost.tier){
    showToast(ghost.name+' 要的是 '+ITEMS[ghost.tier-1].name+'，不是 '+ITEMS[cell.tier-1].name+'！');
    clearSelRing();selected=null;return;
  }
  var earned=orderReward(ghost.tier);
  if(ghost.isVIP) earned=Math.floor(earned*2.5);
  var mesh=cell.mesh,worldPos=mesh.position.clone();
  var ghostEl=document.getElementById('ghost-'+slot);
  clearSelRing();selected=null;board[r][c]=null;
  if(ghost.isVIP) vipActive=false;

  var ghostRect=ghostEl?ghostEl.getBoundingClientRect():null;
  var targetX=ghostRect?ghostRect.left+ghostRect.width/2:innerWidth/2;
  var msp=mesh.position.clone();
  addTween({duration:0.42,ease:'out',
    update:function(t){mesh.position.y=lerp(msp.y,msp.y+4,t);mesh.position.x=msp.x+(targetX<innerWidth/2?-1:1)*t*2;mesh.scale.setScalar(lerp(1,0.1,t));},
    onDone:function(){removeFromScene(mesh);}
  });

  ghostHop(slot);
  playSound('serve');playSound('coins');
  spawnCoinFly(worldPos,document.getElementById('coins-display'));
  if(ghost.isVIP){
    spawnParticles(worldPos.x,worldPos.y+0.5,worldPos.z,0xffd700,40,'star_04');
    showToast('贵宾满意！获得 '+earned+' 金币！');
  } else {
    spawnParticles(worldPos.x,worldPos.y+0.5,worldPos.z,0xffd700);
    showToast(ghost.name+' 收到 '+ITEMS[ghost.tier-1].name+'，给了你 '+earned+' 金币！');
  }
  showFloatLabel3D('+'+earned,worldPos);
  coins+=earned;updateCoinsUI();saveGame();

  ghost.state='waiting';renderGhosts();
  var delay=Math.round(900*decreeMult('ghostspd'));
  setTimeout(function(){
    ghosts[slot]=makeGhost(slot);renderGhosts();
    var nc=document.getElementById('ghost-'+slot);
    if(nc){nc.classList.add('ghost-fly-in');setTimeout(function(){nc.classList.remove('ghost-fly-in');},600);}
  },delay);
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
  if(!selected){showToast('请先选中要上架的物品。');return;}
  var r=selected.r,c=selected.c,cell=board[r][c];if(!cell)return;
  var slotIdx=-1;for(var i=0;i<shelfSize;i++)if(!shelf[i]){slotIdx=i;break;}
  if(slotIdx===-1){showToast('货架已满！');return;}
  var mesh=cell.mesh;board[r][c]=null;clearSelRing();selected=null;
  addTween({duration:0.3,ease:'out',
    update:function(t){mesh.scale.setScalar(lerp(1,0,t));mesh.position.y+=0.05;},
    onDone:function(){removeFromScene(mesh);}
  });
  shelf[slotIdx]={tier:cell.tier};renderShopUI();saveGame();
  showToast(ITEMS[cell.tier-1].name+' 已上架！');
}
function unshelve(slotIdx){
  if(!shelf[slotIdx])return;
  var target=null;
  for(var r=0;r<ROWS&&!target;r++)for(var c=0;c<COLS&&!target;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c))target={r:r,c:c};
  if(!target){showToast('棋盘没有空格，无法下架！');return;}
  var tier=shelf[slotIdx].tier;shelf[slotIdx]=null;
  placeItemMesh(target.r,target.c,tier,true);renderShopUI();saveGame();
  showToast(ITEMS[tier-1].name+' 已下架回棋盘');
}
function collectShelfCoins(){
  var amount=Math.floor(pendingCoins);
  if(amount<=0){showToast('还没有积累的收益！');return;}
  coins+=amount;pendingCoins-=amount;updateCoinsUI();renderShopUI();saveGame();
  playSound('coins');
  showToast('收到货架收益 +'+amount+' 金币！');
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
        itemSprite(def)+'<span class="shelf-rpm">+'+rpm+'/m</span></button>';
    }else{
      slotsHtml+='<div class="shelf-slot empty" data-shelf-idx="'+i+'"><span class="shelf-empty-label">空货架</span></div>';
    }
  }
  var unlockEff=effectiveCost(unlockCost),expandEff=effectiveCost(shelfExpandCost);
  panel.innerHTML=
    '<div class="shop-header"><span class="shop-title">闹鬼小店</span><span class="shop-rpm">+'+perMin+' / 分</span></div>'+
    '<div class="shelf-grid">'+slotsHtml+'</div>'+
    '<div class="shop-actions">'+
      '<button class="btn btn-gold btn-sm" id="btn-shelve">上架</button>'+
      '<button class="btn btn-orange btn-sm" id="btn-collect"'+(pending>0?'':' disabled')+'>收钱'+(pending>0?' +'+pending:'')+'</button>'+
    '</div>'+
    '<div class="shop-spend">'+
      '<button class="btn btn-ghost btn-sm" id="btn-buy-item">买货 '+BUY_PRICES[0]+uiIcon('icon_circle')+'</button>'+
      '<button class="btn btn-ghost btn-sm" id="btn-unlock-cell"'+(lockedLeft>0?'':' disabled hidden')+'>解锁 '+unlockEff+uiIcon('icon_circle')+' ×'+lockedLeft+'</button>'+
      '<button class="btn btn-ghost btn-sm" id="btn-expand-shelf">扩货架 '+expandEff+uiIcon('icon_circle')+'</button>'+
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
  if(coins<price){showToast('金币不够！需要 '+price+' 金币。');return;}
  var target=null;
  for(var r=0;r<ROWS&&!target;r++)for(var c=0;c<COLS&&!target;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c))target={r:r,c:c};
  if(!target){showToast('棋盘没有空格！');return;}
  coins-=price;updateCoinsUI();
  placeItemMesh(target.r,target.c,1,true);saveGame();
  showToast('花了 '+price+' 金币，买入 '+ITEMS[0].name+'！');
  renderShopUI();
}
function unlockCell(){
  if(lockedCells.size===0){showToast('所有格子都已解锁！');return;}
  var cost=effectiveCost(unlockCost);
  if(coins<cost){showToast('金币不够！解锁需要 '+cost+' 金币。');return;}
  var key=Array.from(lockedCells)[0];lockedCells.delete(key);
  coins-=cost;unlockCost*=2;
  updateCoinsUI();updateTileLockedVisuals();renderShopUI();saveGame();
  showToast('解锁了格子！');
}
function expandShelf(){
  if(shelfSize>=12){showToast('货架已扩到最大 12 格！');return;}
  var cost=effectiveCost(shelfExpandCost);
  if(coins<cost){showToast('金币不够！扩货架需要 '+cost+' 金币。');return;}
  coins-=cost;shelfExpandCost*=2;shelfSize+=2;shelf.push(null,null);
  updateCoinsUI();renderShopUI();saveGame();
  showToast('货架扩大到 '+shelfSize+' 格！');
}

// ═══════════════════════════════════════════════════════════
//  NIGHT RAID
// ═══════════════════════════════════════════════════════════
function tickRaid(dt){
  if(raidActive){
    // Move imps
    raidImps.forEach(function(imp){
      if(!imp.alive)return;
      imp.walkT+=dt*0.04; // fraction per second; full walk ~25s
      if(imp.walkT>=1){
        // reached shop
        imp.alive=false; imp.defeated=false;
        coins=Math.max(0,coins-20);
        updateCoinsUI();saveGame();
        if(imp.el){imp.el.remove();imp.el=null;}
        showToast('捣蛋鬼溜进了小店，偷走了 20 金币！');
        checkRaidEnd();
      } else {
        // Update CSS position
        if(imp.el){
          imp.el.style.left=(lerp(imp.startX,imp.endX,imp.walkT)*100)+'%';
          imp.el.style.top =(lerp(imp.startY,imp.endY,imp.walkT)*100)+'%';
          setActorFrame(imp.el.firstElementChild,'imp',imp.walkT*25,7);
        }
      }
    });
    return;
  }

  // Count up timer
  var elapsed=(Date.now()-gameStartMs)/1000;
  // Warning 5s before raid
  if(!raidWarned && elapsed >= raidNextAt-5){
    raidWarned=true;
    showRaidWarning();
  }
  if(elapsed >= raidNextAt){
    raidWarned=false;
    startRaid();
  }
}

function showRaidWarning(){
  playSound('warning');
  var banner=document.getElementById('raid-banner');
  if(banner){banner.classList.add('show');setTimeout(function(){banner.classList.remove('show');},5000);}
  document.getElementById('canvas-wrapper').classList.add('raid-warn');
  setTimeout(function(){document.getElementById('canvas-wrapper').classList.remove('raid-warn');},5000);
}

function startRaid(){
  raidWave++;
  raidActive=true;
  document.getElementById('canvas-wrapper').classList.add('raid-active');
  var hp=Math.min(3,1+Math.floor((raidWave-1)/3));
  var count=3+Math.floor(Math.random()*3); // 3-5
  raidImps=[];
  var impContainer=document.getElementById('imp-container');
  if(impContainer) impContainer.innerHTML='';

  for(var i=0;i<count;i++){
    (function(idx,impHp){
      var el=document.createElement('button');
      el.type='button';el.setAttribute('aria-label','捣蛋鬼 '+(idx+1));
      el.className='imp';
      var sx=10+idx*(80/(count-1||1));
      el.style.left=sx+'%'; el.style.top='8%';
      el.innerHTML=actorMarkup('imp')+'<span class="imp-hp">'+impHp+'</span>';
      if(impContainer) impContainer.appendChild(el);

      var imp={hp:impHp,maxHp:impHp,alive:true,defeated:false,el:el,
        startX:sx/100,startY:0.08,endX:0.45+Math.random()*0.1,endY:0.75,walkT:0};
      raidImps.push(imp);

      el.addEventListener('click',function(){attackImp(idx);});
    })(i, hp);
  }
  showToast('第 '+raidWave+' 波夜袭开始！共 '+count+' 只捣蛋鬼！');
}

function attackImp(idx){
  if(!selected){showToast('请先选中防御用的物品。');return;}
  var imp=raidImps[idx];
  if(!imp||!imp.alive)return;
  var r=selected.r,c=selected.c,cell=board[r][c];if(!cell)return;

  clearSelRing();selected=null;
  var mesh=cell.mesh,worldPos=mesh.position.clone();
  board[r][c]=null;
  playSound('hit');
  addTween({duration:0.3,ease:'out',
    update:function(t){mesh.scale.setScalar(lerp(1,0,t));},
    onDone:function(){removeFromScene(mesh);}
  });

  if(cell.tier>=imp.hp){
    // Defeated
    imp.alive=false;imp.defeated=true;
    if(imp.el){imp.el.disabled=true;imp.el.classList.add('imp-defeated');setTimeout(function(){if(imp.el)imp.el.remove();},500);}
    spawnParticles(worldPos.x,worldPos.y,worldPos.z,0xff4400,15);
    showToast('击退了捣蛋鬼！');
  } else {
    // Chip damage
    imp.hp--;
    if(imp.el){
      var hpEl=imp.el.querySelector('.imp-hp');
      if(hpEl)hpEl.textContent=imp.hp;
      imp.el.classList.add('imp-hit');
      setTimeout(function(){if(imp.el)imp.el.classList.remove('imp-hit');},300);
    }
    showToast('伤害 -1，捣蛋鬼还有 '+imp.hp+' 血！');
  }
  checkRaidEnd();
}

function checkRaidEnd(){
  var alive=raidImps.filter(function(i){return i.alive;});
  if(alive.length>0)return;
  var defeated=raidImps.filter(function(i){return i.defeated;}).length;
  raidActive=false;
  document.getElementById('canvas-wrapper').classList.remove('raid-active');
  var reward=50+10*defeated;
  coins+=reward;updateCoinsUI();saveGame();
  playSound('coins');
  showToast('守住了商店！击退 '+defeated+' 只，奖励 +'+reward+' 金币！');
  // Set next raid
  raidNextAt=(Date.now()-gameStartMs)/1000 + 150;
  renderShopUI();
  var impContainer=document.getElementById('imp-container');
  if(impContainer)impContainer.innerHTML='';
}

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
  var iHits=raycaster.intersectObjects(itemGroup.children,true);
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

function onCanvasPointerDown(e){
  if(mergeInProgress||canvasPointerId!==null||e.button!==0)return;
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
  if(e.pointerId!==canvasPointerId||pointerItem)return;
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
  if(mergeInProgress||wasOrbiting)return;
  var moved=Math.hypot(e.clientX-pointerDownCoords.x,e.clientY-pointerDownCoords.y);
  pointRay(e);
  var target=itemUnderPointer();
  if(moved>8){
    if(!source||!board[source.r][source.c])return;
    var drop=document.elementFromPoint(e.clientX,e.clientY);
    var ghost=drop&&drop.closest('.ghost-card:not(.ghost-waiting)');
    var imp=drop&&drop.closest('.imp:not(.imp-defeated)');
    if(ghost||imp){
      selected=source;
      if(ghost)serveGhost(Number(ghost.id.split('-')[1]));
      else attackImp(raidImps.findIndex(function(i){return i.el===imp;}));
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
  if(sel&&sel.tier===cell.tier){doMerge(selected.r,selected.c,r,c);}
  else{selected={r:r,c:c};showSelRing(r,c);bounceScale(cell.mesh,1.12,0.18);}
}
function onTileClick(r,c){
  if(lockedCells.has(r+','+c)){showToast('这个格子被锁住了！花 '+effectiveCost(unlockCost)+' 金币解锁。');return;}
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
  if(board[r][c])return;
  ensureTray();var tier=trayQueue.shift();ensureTray();
  placeItemMesh(r,c,tier,true);updateTrayUI();flashTile(r,c);saveGame();
}
function flashTile(r,c){
  var tile=tileMeshes[r*COLS+c];
  var orig=new THREE.Color(lockedCells.has(r+','+c)?0x1a0a2e:0x2c1c55);
  var flash=new THREE.Color(0xff8c1a);
  addTween({duration:0.35,ease:'linear',update:function(t){tile.material.color.lerpColors(flash,orig,t);}});
}

// ═══════════════════════════════════════════════════════════
//  MERGE
// ═══════════════════════════════════════════════════════════
function doMerge(r1,c1,r2,c2){
  var a=board[r1][c1],b=board[r2][c2];
  if(!a||!b||a.tier!==b.tier)return;
  if(a.tier>=8){showToast('金南瓜已经是顶级了，不能再合！');clearSelRing();selected=null;return;}
  mergeInProgress=true;
  var newTier=a.tier+1,earned=ITEMS[a.tier-1].mergeCoins;
  clearSelRing();selected=null;
  var m1=a.mesh,m2=b.mesh,p1=m1.position.clone(),p2=m2.position.clone();
  board[r1][c1]=null;board[r2][c2]=null;
  addTween({duration:0.26,ease:'linear',
    update:function(t){m1.position.lerpVectors(p1,p2,t);m1.scale.setScalar(1-t*0.4);},
    onDone:function(){
      removeFromScene(m1);removeFromScene(m2);
      var nm=placeItemMesh(r2,c2,newTier,false);
      bounceScale(nm,1.6,0.4);
      spawnParticles(p2.x,p2.y,p2.z,0xffd700);
      playSound('merge');
      showFloatLabel3D('+'+earned,p2);
      showToast(ITEMS[a.tier-1].name+' ×2 → '+ITEMS[newTier-1].name+'！+'+earned+' 金币');
      coins+=earned;updateCoinsUI();saveGame();
      mergeInProgress=false;checkGameOver();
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
  for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++){
    var t=board[r][c]?board[r][c].tier:null;if(!t)continue;
    if(c+1<COLS&&board[r][c+1]&&board[r][c+1].tier===t)return;
    if(r+1<ROWS&&board[r+1][c]&&board[r+1][c].tier===t)return;
  }
  showModal('棋盘满了！','没有可合成的对子了。\n最终金币：'+coins);
}

// ═══════════════════════════════════════════════════════════
//  IDLE ANIMATIONS
// ═══════════════════════════════════════════════════════════
function tickIdle(dt){
  idleT+=dt;
  itemGroup.traverse(function(mesh){
    if(!mesh.isMesh||mesh.userData.type!=='item')return;
    var r=mesh.userData.r,c=mesh.userData.c;if(r===undefined)return;
    var cell=board[r]&&board[r][c];if(!cell||cell.mesh!==mesh)return;
    var base=cellPos(r,c);
    mesh.position.y=base.y+itemH(cell.tier)/2+Math.sin(idleT*1.2+r*0.7+c*0.5)*0.025;
  });
  if(selRing)selRing.scale.setScalar(1+Math.sin(idleT*4)*0.08);
}

// ═══════════════════════════════════════════════════════════
//  RENDER LOOP
// ═══════════════════════════════════════════════════════════
function animate(now){
  requestAnimationFrame(animate);
  var dt=Math.min((now-lastTime)/1000,0.1);lastTime=now;

  // Smooth orbit
  camTheta  +=(camTargetTheta  -camTheta  )*0.08;
  camPhi    +=(camTargetPhi    -camPhi    )*0.08;
  camRadius +=(camTargetRadius -camRadius )*0.08;
  setCameraFromSpherical();

  var activeTweens=animQueue;animQueue=[];
  activeTweens.forEach(function(tw){if(!tw.update(dt))animQueue.push(tw);});
  tickIdle(dt);tickGhostFloat(dt);tickShelfEarnings(now);tickRaid(dt);
  renderer.render(scene,camera);
}

// ═══════════════════════════════════════════════════════════
//  UI HELPERS
// ═══════════════════════════════════════════════════════════
function updateCoinsUI(){document.getElementById('coin-count').textContent=coins;}
function showToast(msg){
  var container=document.getElementById('toast-container');
  while(container.children.length>=3)container.removeChild(container.lastChild);
  var el=document.createElement('div');el.className='toast';el.textContent=msg;
  container.prepend(el);setTimeout(function(){el.remove();},2600);
}
function showFloatLabel3D(text,worldPos){
  var v=worldPos.clone().project(camera);
  var rect=renderer.domElement.getBoundingClientRect();
  var sx=(v.x*0.5+0.5)*rect.width+rect.left,sy=(-v.y*0.5+0.5)*rect.height+rect.top;
  var el=document.createElement('div');el.className='float-label';el.textContent=text;
  el.style.left=sx+'px';el.style.top=sy+'px';
  document.body.appendChild(el);setTimeout(function(){el.remove();},1300);
}
function showOfflineModal(offlineMins,earned){
  var h=Math.floor(offlineMins/60),m=Math.floor(offlineMins%60);
  var timeStr=h>0?h+'小时'+m+'分':m+'分钟';
  var el=document.getElementById('offline-overlay');
  document.getElementById('offline-time').textContent='你离开了 '+timeStr;
  document.getElementById('offline-earned').textContent='小店赚了 +'+earned+' 金币';
  document.getElementById('offline-btn').onclick=function(){
    coins+=earned;updateCoinsUI();renderShopUI();saveGame();
    el.classList.remove('show');
  };
  el.classList.add('show');
}
function showModal(title,body){
  document.getElementById('modal-title').textContent=title;
  document.getElementById('modal-body').textContent=body;
  document.getElementById('overlay').classList.add('show');
}
function hideModal(){document.getElementById('overlay').classList.remove('show');}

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
  var floor=new THREE.Mesh(new THREE.PlaneGeometry(11,11),surface(data.floor,2));
  floor.name='Shop floor';floor.rotation.x=-Math.PI/2;floor.position.y=-0.15;
  floor.receiveShadow=true;scene.add(floor);
  var bricks=surface(data.wall,2);
  for(var i=0;i<4;i++){
    var angle=i*Math.PI/2;
    var wall=new THREE.Mesh(new THREE.PlaneGeometry(11,2.7),bricks);
    wall.name='Shop wall';wall.rotation.y=angle;
    wall.position.set(-Math.sin(angle)*5.5,1.2,-Math.cos(angle)*5.5);
    scene.add(wall);
  }
  var bytes=atob(data.sky.rgba16le), halves=new Uint16Array(bytes.length/2);
  for(var j=0;j<halves.length;j++)halves[j]=bytes.charCodeAt(j*2)|(bytes.charCodeAt(j*2+1)<<8);
  var hdr=new THREE.DataTexture(halves,data.sky.width,data.sky.height,THREE.RGBAFormat,THREE.HalfFloatType);
  hdr.mapping=THREE.EquirectangularReflectionMapping;hdr.flipY=true;hdr.needsUpdate=true;
  hdr.minFilter=hdr.magFilter=THREE.LinearFilter;
  scene.background=hdr;scene.environment=hdr;
}

// ═══════════════════════════════════════════════════════════
//  THREE.JS INIT
// ═══════════════════════════════════════════════════════════
function initThree(){
  var wrapper=document.getElementById('canvas-wrapper');
  var W=wrapper.clientWidth||320,H=wrapper.clientHeight||W;
  var rW=W>10?W:320,rH=H>10?H:320;
  renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'default'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(rW,rH);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x1a1033);
  wrapper.appendChild(renderer.domElement);
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(52,rW/(rH||rW),0.1,100); // wider FOV = less tall
  camRadius=camTargetRadius=defaultCameraRadius();
  setCameraFromSpherical();
  initShopAssets();
  scene.add(new THREE.AmbientLight(0x4b2080,0.6));
  var key=new THREE.DirectionalLight(0xffe8c0,1.2);
  key.position.set(5,10,6);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.camera.left=-8;key.shadow.camera.right=8;
  key.shadow.camera.top=8;key.shadow.camera.bottom=-8;
  key.shadow.camera.near=0.5;key.shadow.camera.far=40;
  scene.add(key);
  var pt=new THREE.PointLight(0xff8c1a,1.4,20);pt.position.set(-3,4,3);scene.add(pt);
  var rim=new THREE.DirectionalLight(0x3030cc,0.4);rim.position.set(-5,2,-4);scene.add(rim);
  var tileGeo=new THREE.BoxGeometry(TILE_SIZE,0.12,TILE_SIZE);
  var bx=-((COLS-1)*CELL)/2,bz=-((ROWS-1)*CELL)/2;
  for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++){
    var tile=new THREE.Mesh(tileGeo,new THREE.MeshStandardMaterial({color:0x2c1c55,roughness:0.7,metalness:0.2}));
    tile.position.set(bx+c*CELL,BOARD_Y-0.06,bz+r*CELL);
    tile.receiveShadow=true;tile.userData={type:'tile',r:r,c:c};
    scene.add(tile);tileMeshes.push(tile);
  }
  itemGroup=new THREE.Group();scene.add(itemGroup);
  raycaster=new THREE.Raycaster();ndcPointer=new THREE.Vector2();

  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown,{passive:false});
  renderer.domElement.addEventListener('pointermove', onCanvasPointerMove,{passive:true});
  renderer.domElement.addEventListener('pointerup',   onCanvasPointerUp,  {passive:true});
  renderer.domElement.addEventListener('pointercancel',cancelCanvasPointer);
  renderer.domElement.addEventListener('wheel',       onCanvasWheel,      {passive:false});
  renderer.domElement.addEventListener('touchstart',  onCanvasTouchStart, {passive:true});
  renderer.domElement.addEventListener('touchmove',   onCanvasTouchMove,  {passive:true});

  new ResizeObserver(function(){
    var atDefault=Math.abs(camTargetRadius-defaultCameraRadius())<0.01;
    var nW=wrapper.clientWidth||320,nH=wrapper.clientHeight||nW;
    renderer.setSize(nW,nH);camera.aspect=nW/(nH||nW);camera.updateProjectionMatrix();
    if(atDefault)camRadius=camTargetRadius=defaultCameraRadius();
  }).observe(wrapper);

  // Reset-view button
  var rvBtn=document.getElementById('btn-reset-view');
  if(rvBtn)rvBtn.addEventListener('click',resetCamera);
}

// ═══════════════════════════════════════════════════════════
//  GAME INIT  (fresh start)
// ═══════════════════════════════════════════════════════════
function initGame(){
  board=newBoard();itemGroup.clear();clearSelRing();
  selected=null;animQueue=[];mergeInProgress=false;
  coins=0;trayQueue=[];pendingCoins=0;lastTickMs=0;
  shelf=[];shelfSize=4;unlockCost=50;shelfExpandCost=100;
  for(var i=0;i<shelfSize;i++)shelf.push(null);
  lockedCells=new Set();
  LOCKED_CELLS.forEach(function(rc){lockedCells.add(rc[0]+','+rc[1]);});
  decree=null;decreeDateKey='';
  ghostSpawnCount=0;vipActive=false;
  raidWave=0;raidActive=false;raidTimer=0;raidNextAt=120;raidWarned=false;
  gameStartMs=Date.now();
  var impContainer=document.getElementById('imp-container');
  if(impContainer)impContainer.innerHTML='';
  document.getElementById('canvas-wrapper').classList.remove('raid-active','raid-warn');
  updateCoinsUI();updateTileLockedVisuals();
  placeItemMesh(0,0,1,false);placeItemMesh(0,2,1,false);placeItemMesh(1,1,2,false);
  ensureTray();updateTrayUI();
  ghosts=[];for(var i=0;i<NUM_GHOSTS;i++)ghosts.push(makeGhost(i));
  renderGhosts();renderShopUI();updateDecreeBadge();
  clearSave();
  // Show decree selection for a new game
  showDecreeModal(null);
}

// ═══════════════════════════════════════════════════════════
//  BOOTSTRAP
// ═══════════════════════════════════════════════════════════
function showFallback(msg){
  document.getElementById('canvas-wrapper').innerHTML=
    '<div style="padding:20px;text-align:center;color:#9980cc;font-size:13px;line-height:1.6">⚠️ '+msg+'<br>请用 Chrome 或 Safari 打开。</div>';
}

async function startGame(){
  try{
    await initSprites();
    initThree();
    var result=loadGame();
    var restored=result.ok;
    if(!restored){
      board=newBoard();lockedCells=new Set();
      LOCKED_CELLS.forEach(function(rc){lockedCells.add(rc[0]+','+rc[1]);});
      placeItemMesh(0,0,1,false);placeItemMesh(0,2,1,false);placeItemMesh(1,1,2,false);
      shelf=[];for(var i=0;i<shelfSize;i++)shelf.push(null);
    }
    updateCoinsUI();updateTileLockedVisuals();
    ensureTray();updateTrayUI();
    ghostSpawnCount=0;vipActive=false;
    raidActive=false;raidTimer=0;
    raidNextAt=120;raidWarned=false;
    gameStartMs=Date.now();
    ghosts=[];for(var i=0;i<NUM_GHOSTS;i++)ghosts.push(makeGhost(i));
    renderGhosts();renderShopUI();updateDecreeBadge();

    // Show decree if: no decree yet, OR it's a new day
    // Offline earnings
    if(restored&&result.lastSeen>0){
      var offlineMins=(Date.now()-result.lastSeen)/60000;
      var cappedMins=Math.min(offlineMins,480);
      var rpm=shelfEarningsPerMin();
      var offlineEarned=Math.floor(rpm*cappedMins);
      if(offlineMins>=1&&rpm>0&&offlineEarned>0) showOfflineModal(offlineMins,offlineEarned);
    }
    if(!decree || decreeDateKey!==todayKey())showDecreeModal(null);

    requestAnimationFrame(function(t){lastTime=t;animate(t);});
  }catch(e){
    console.error('Game init failed:',e);
    showFallback('3D 初始化失败：'+e.message);
  }
}

window.addEventListener('beforeunload',saveGame);

if(document.readyState==='complete'){startGame();}
else{window.addEventListener('load',startGame);}

document.getElementById('btn-restart').addEventListener('click',function(){hideModal();initGame();});
