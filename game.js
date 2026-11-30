/**
 * Merge-2 Haunted Shop  –  game.js
 * Step 4a: + localStorage save/load (key: haunted-shop-save-v1)
 * Three.js r148 UMD global (vendor/three.min.js)
 */

// ═══════════════════════════════════════════════════════════
//  DATA
// ═══════════════════════════════════════════════════════════
var ITEMS = [
  { tier:1, name:'蜡烛',     emoji:'🕯️', color:0x6b5a38, mergeCoins:10,  orderReward:15   },
  { tier:2, name:'南瓜',     emoji:'🎃',  color:0x8b4500, mergeCoins:20,  orderReward:30   },
  { tier:3, name:'蝙蝠糖',   emoji:'🦇',  color:0x5b2f8e, mergeCoins:40,  orderReward:60   },
  { tier:4, name:'幽灵饼干', emoji:'👻',  color:0x2b5a8e, mergeCoins:80,  orderReward:120  },
  { tier:5, name:'女巫药水', emoji:'🧪',  color:0x2b7a3e, mergeCoins:160, orderReward:240  },
  { tier:6, name:'闹鬼灯笼', emoji:'🏮',  color:0x8e2b2b, mergeCoins:320, orderReward:480  },
  { tier:7, name:'骷髅蛋糕', emoji:'💀',  color:0x3a3a3a, mergeCoins:640, orderReward:960  },
  { tier:8, name:'金南瓜',   emoji:'🌟',  color:0xd4a000, mergeCoins:0,   orderReward:1500 },
];

var SHELF_RATE      = 10;
var BUY_PRICES      = [10, 20, 40, 80, 160, 320, 640, 1280];
var GHOST_NAMES     = ['Boo','Casper Jr.','Mimi','Wisp','Spooky','Luna','Pip','Nox'];
var ORDER_WEIGHTS   = [{tier:1,w:40},{tier:2,w:30},{tier:3,w:20},{tier:4,w:10}];
var TRAY_WEIGHTS    = [{tier:1,w:55},{tier:2,w:33},{tier:3,w:12}];
var NUM_GHOSTS      = 3;
var LOCKED_CELLS    = [[4,4],[4,5],[5,3],[5,4],[5,5],[3,5]];
var SAVE_KEY        = 'haunted-shop-save-v1';

// ═══════════════════════════════════════════════════════════
//  BOARD CONSTANTS
// ═══════════════════════════════════════════════════════════
var COLS        = 6;
var ROWS        = 6;
var CELL        = 1.1;
var TILE_SIZE   = CELL - 0.08;
var ITEM_H_BASE = 0.22;
var ITEM_H_STEP = 0.08;
var BOARD_Y     = 0;
var CAM_DIST    = COLS * CELL * 0.9;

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

function newBoard() {
  var b = [];
  for (var r=0;r<ROWS;r++) { b.push([]); for (var c=0;c<COLS;c++) b[r].push(null); }
  return b;
}

// ═══════════════════════════════════════════════════════════
//  SAVE / LOAD
// ═══════════════════════════════════════════════════════════
function saveGame() {
  try {
    // Serialise board: array of {r,c,tier} for occupied cells only
    var boardData = [];
    for (var r=0;r<ROWS;r++) for (var c=0;c<COLS;c++) {
      if (board[r][c]) boardData.push({r:r, c:c, tier:board[r][c].tier});
    }
    var data = {
      coins:          coins,
      board:          boardData,
      shelf:          shelf.map(function(s){ return s ? s.tier : null; }),
      shelfSize:      shelfSize,
      unlockCost:     unlockCost,
      shelfExpandCost:shelfExpandCost,
      lockedCells:    Array.from(lockedCells),
      lastSeen:       Date.now(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch(e) { /* storage might be blocked in file:// on some browsers */ }
}

function loadGame() {
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    var data = JSON.parse(raw);
    if (typeof data.coins !== 'number') return false;

    coins           = data.coins;
    shelfSize       = data.shelfSize       || 4;
    unlockCost      = data.unlockCost      || 50;
    shelfExpandCost = data.shelfExpandCost || 100;

    // Restore locked cells
    lockedCells = new Set(data.lockedCells || []);

    // Restore shelf (tiers only; mesh not needed)
    shelf = [];
    var savedShelf = data.shelf || [];
    for (var i=0;i<shelfSize;i++) {
      var t = savedShelf[i];
      shelf.push(t ? {tier:t} : null);
    }

    // Restore board (place meshes without animation)
    board = newBoard();
    var boardData = data.board || [];
    for (var i=0;i<boardData.length;i++) {
      var cell = boardData[i];
      if (cell.r>=0 && cell.r<ROWS && cell.c>=0 && cell.c<COLS && cell.tier>=1 && cell.tier<=8) {
        placeItemMesh(cell.r, cell.c, cell.tier, false);
      }
    }

    return { ok: true, lastSeen: data.lastSeen || 0 };
  } catch(e) {
    return { ok: false, lastSeen: 0 };
  }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch(e) {}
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
var tgtPX=0, tgtPZ=0, curPX=0, curPZ=0;

// ═══════════════════════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════════════════════
function lerp(a,b,t) { return a+(b-a)*t; }
function easeOutCubic(t)  { return 1-(1-t)*(1-t)*(1-t); }
function easeOutBounce(t) {
  var n=7.5625,d=2.75;
  if(t<1/d)   return n*t*t;
  if(t<2/d)   return n*(t-=1.5/d)*t+0.75;
  if(t<2.5/d) return n*(t-=2.25/d)*t+0.9375;
  return n*(t-=2.625/d)*t+0.984375;
}
function weightedRandom(weights) {
  var total=0,i; for(i=0;i<weights.length;i++) total+=weights[i].w;
  var r=Math.random()*total;
  for(i=0;i<weights.length;i++){r-=weights[i].w; if(r<=0) return weights[i].tier;}
  return weights[0].tier;
}
function itemH(tier) { return ITEM_H_BASE+(tier-1)*ITEM_H_STEP; }
function cellPos(r,c) {
  return new THREE.Vector3(-((COLS-1)*CELL)/2+c*CELL, BOARD_Y, -((ROWS-1)*CELL)/2+r*CELL);
}

// ═══════════════════════════════════════════════════════════
//  TWEEN ENGINE
// ═══════════════════════════════════════════════════════════
function addTween(opts) {
  var elapsed=0, duration=opts.duration, ease=opts.ease||'linear';
  animQueue.push({ update: function(dt) {
    elapsed+=dt;
    var t=Math.min(elapsed/duration,1);
    var et = ease==='bounce'?easeOutBounce(t): ease==='out'?easeOutCubic(t):t;
    opts.update(et);
    if(t>=1){ if(opts.onDone) opts.onDone(); return true; }
    return false;
  }});
}
function bounceScale(mesh,peak,duration) {
  addTween({duration:duration, ease:'out', update:function(t){
    mesh.scale.setScalar(t<0.5?lerp(1,peak,t*2):lerp(peak,1,(t-0.5)*2));
  }});
}

// ═══════════════════════════════════════════════════════════
//  EMOJI TEXTURES
// ═══════════════════════════════════════════════════════════
var emojiCache = {};
function emojiTex(emoji) {
  if(emojiCache[emoji]) return emojiCache[emoji];
  var c=document.createElement('canvas'); c.width=c.height=128;
  var ctx=c.getContext('2d');
  ctx.font='72px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(emoji,64,68);
  return (emojiCache[emoji]=new THREE.CanvasTexture(c));
}

// ═══════════════════════════════════════════════════════════
//  ITEM MESH
// ═══════════════════════════════════════════════════════════
function createItemMesh(tier) {
  var def=ITEMS[tier-1], h=itemH(tier), s=TILE_SIZE*0.74;
  var mesh=new THREE.Mesh(
    new THREE.BoxGeometry(s,h,s),
    new THREE.MeshStandardMaterial({color:def.color,roughness:0.4,metalness:0.3,
      emissive:def.color,emissiveIntensity:0.12+tier*0.04})
  );
  mesh.castShadow=true;
  var face=new THREE.Mesh(
    new THREE.PlaneGeometry(s*0.88,s*0.88),
    new THREE.MeshBasicMaterial({map:emojiTex(def.emoji),transparent:true,depthWrite:false})
  );
  face.rotation.x=-Math.PI/2; face.position.y=h/2+0.003; mesh.add(face);
  if(tier>=4){
    var ring=new THREE.Mesh(
      new THREE.TorusGeometry(s*0.56,0.015,8,32),
      new THREE.MeshBasicMaterial({color:0xffd700,transparent:true,opacity:0.5})
    );
    ring.rotation.x=Math.PI/2; ring.position.y=h/2+0.012; mesh.add(ring);
  }
  mesh.userData={type:'item',tier:tier};
  return mesh;
}

function placeItemMesh(r,c,tier,animate) {
  if(animate===undefined) animate=true;
  var mesh=createItemMesh(tier);
  var pos=cellPos(r,c);
  var targetY=pos.y+itemH(tier)/2;
  mesh.position.set(pos.x, animate?pos.y+6:targetY, pos.z);
  mesh.userData.r=r; mesh.userData.c=c;
  itemGroup.add(mesh);
  board[r][c]={tier:tier,mesh:mesh};
  if(animate){
    addTween({duration:0.45,ease:'bounce',update:function(t){
      mesh.position.y=lerp(pos.y+6,targetY,t);
      mesh.scale.setScalar(lerp(0.5,1,t));
    }});
  }
  return mesh;
}
function removeFromScene(mesh){ itemGroup.remove(mesh); }

// ═══════════════════════════════════════════════════════════
//  LOCKED TILE VISUALS
// ═══════════════════════════════════════════════════════════
function updateTileLockedVisuals() {
  tileMeshes.forEach(function(tile){
    var key=tile.userData.r+','+tile.userData.c;
    tile.material.color.set(lockedCells.has(key)?0x1a0a2e:0x2c1c55);
    tile.material.emissiveIntensity=lockedCells.has(key)?0.05:0;
  });
}

// ═══════════════════════════════════════════════════════════
//  SELECTION RING
// ═══════════════════════════════════════════════════════════
function showSelRing(r,c) {
  clearSelRing();
  var cell=board[r][c]; if(!cell) return;
  var pos=cellPos(r,c);
  selRing=new THREE.Mesh(
    new THREE.TorusGeometry(TILE_SIZE*0.52,0.025,8,36),
    new THREE.MeshBasicMaterial({color:0xffd700})
  );
  selRing.rotation.x=Math.PI/2;
  selRing.position.set(pos.x,pos.y+itemH(cell.tier)+0.02,pos.z);
  scene.add(selRing);
}
function clearSelRing(){ if(selRing){scene.remove(selRing);selRing=null;} }

// ═══════════════════════════════════════════════════════════
//  PARTICLES
// ═══════════════════════════════════════════════════════════
function spawnParticles(wx,wy,wz,color){
  color=color||0xffd700;
  var N=20, pos=new Float32Array(N*3), vel=[];
  for(var i=0;i<N;i++){
    pos[i*3]=wx;pos[i*3+1]=wy;pos[i*3+2]=wz;
    var a=(i/N)*Math.PI*2+Math.random()*0.4,sp=0.04+Math.random()*0.07;
    vel.push({x:Math.cos(a)*sp,y:0.04+Math.random()*0.05,z:Math.sin(a)*sp});
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  var mat=new THREE.PointsMaterial({color:color,size:0.09,transparent:true,depthWrite:false});
  var pts=new THREE.Points(geo,mat); scene.add(pts);
  var el=0;
  animQueue.push({update:function(dt){
    el+=dt; var t=el/0.9;
    var pa=geo.attributes.position.array;
    for(var i=0;i<N;i++){pa[i*3]+=vel[i].x;pa[i*3+1]+=vel[i].y-t*0.025;pa[i*3+2]+=vel[i].z;}
    geo.attributes.position.needsUpdate=true;
    mat.opacity=Math.max(0,1-t);
    if(el>=0.9){scene.remove(pts);return true;} return false;
  }});
}

function spawnCoinFly(fromWorldPos,toEl){
  if(!toEl) return;
  var toRect=toEl.getBoundingClientRect();
  var toX=toRect.left+toRect.width/2, toY=toRect.top+toRect.height/2;
  var fromV=fromWorldPos.clone().project(camera);
  var rect=renderer.domElement.getBoundingClientRect();
  var fromX=(fromV.x*0.5+0.5)*rect.width+rect.left;
  var fromY=(-fromV.y*0.5+0.5)*rect.height+rect.top;
  for(var i=0;i<8;i++){
    (function(delay){
      var el=document.createElement('div');
      el.className='coin-fly'; el.textContent='🪙';
      el.style.left=fromX+'px'; el.style.top=fromY+'px';
      document.body.appendChild(el);
      setTimeout(function(){
        el.style.transition='left 0.55s cubic-bezier(0.4,0,0.2,1),top 0.55s cubic-bezier(0.4,0,0.2,1),opacity 0.2s 0.4s';
        el.style.left=toX+'px'; el.style.top=toY+'px'; el.style.opacity='0';
      },delay);
      setTimeout(function(){ el.remove(); },delay+800);
    })(i*40);
  }
}

// ═══════════════════════════════════════════════════════════
//  TRAY
// ═══════════════════════════════════════════════════════════
function ensureTray(){
  while(trayQueue.length<2) trayQueue.push(weightedRandom(TRAY_WEIGHTS));
}
function updateTrayUI(){
  ensureTray();
  var curDef=ITEMS[trayQueue[0]-1], nxtDef=ITEMS[trayQueue[1]-1];
  var ce=document.getElementById('tray-current');
  var ne=document.getElementById('tray-next');
  ce.textContent=curDef.emoji; ce.className='tray-item current tier-'+curDef.tier;
  ne.textContent=nxtDef.emoji; ne.className='tray-item next tier-'+nxtDef.tier;
}

// ═══════════════════════════════════════════════════════════
//  GHOST CUSTOMERS
// ═══════════════════════════════════════════════════════════
function makeGhost(slot){
  return {
    slot:slot, state:'active',
    name:GHOST_NAMES[Math.floor(Math.random()*GHOST_NAMES.length)],
    tier:weightedRandom(ORDER_WEIGHTS),
    phase:Math.random()*Math.PI*2,
  };
}

function renderGhosts(){
  var container=document.getElementById('ghost-container');
  container.innerHTML='';
  ghosts.forEach(function(g,i){
    var card=document.createElement('div');
    card.className='ghost-card'+(g.state==='waiting'?' ghost-waiting':'');
    card.id='ghost-'+i;
    if(g.state==='active'){
      var item=ITEMS[g.tier-1];
      card.innerHTML=
        '<div class="ghost-icon" id="ghost-icon-'+i+'">👻</div>'+
        '<div class="ghost-name">'+g.name+'</div>'+
        '<div class="ghost-order">'+
          '<span class="ghost-want">'+item.emoji+'</span>'+
          '<span class="ghost-reward">+'+item.orderReward+'🪙</span>'+
        '</div>';
    } else {
      card.innerHTML=
        '<div class="ghost-icon" id="ghost-icon-'+i+'" style="opacity:0.4">💨</div>'+
        '<div class="ghost-name" style="color:#6650aa">等待中…</div>'+
        '<div class="ghost-order">&nbsp;</div>';
    }
    card.addEventListener('pointerdown',(function(idx){
      return function(e){e.stopPropagation();serveGhost(idx);};
    })(i));
    container.appendChild(card);
  });
}

function tickGhostFloat(dt){
  ghostT+=dt;
  ghosts.forEach(function(g,i){
    var icon=document.getElementById('ghost-icon-'+i);
    if(!icon||g.state==='waiting') return;
    if(!icon.dataset.hopping) icon.style.transform='translateY('+(Math.sin(ghostT*1.8+g.phase)*4)+'px)';
  });
}

function ghostHop(slot){
  var icon=document.getElementById('ghost-icon-'+slot); if(!icon) return;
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
  if(!ghost||ghost.state!=='active') return;
  if(!selected){showToast('👆 先点棋盘上的货，再点鬼顾客来交单！');return;}
  var r=selected.r,c=selected.c;
  var cell=board[r][c]; if(!cell) return;
  if(cell.tier!==ghost.tier){
    var want=ITEMS[ghost.tier-1],got=ITEMS[cell.tier-1];
    showToast('👻 '+ghost.name+' 要的是 '+want.emoji+want.name+'，不是 '+got.emoji+got.name+'！');
    clearSelRing();selected=null; return;
  }
  var earned=ITEMS[ghost.tier-1].orderReward;
  var mesh=cell.mesh, worldPos=mesh.position.clone();
  var ghostEl=document.getElementById('ghost-'+slot);
  clearSelRing();selected=null; board[r][c]=null;
  var ghostRect=ghostEl?ghostEl.getBoundingClientRect():null;
  var targetX=ghostRect?ghostRect.left+ghostRect.width/2:innerWidth/2;
  var msp=mesh.position.clone();
  addTween({duration:0.42,ease:'out',
    update:function(t){
      mesh.position.y=lerp(msp.y,msp.y+4,t);
      mesh.position.x=msp.x+(targetX<innerWidth/2?-1:1)*t*2;
      mesh.scale.setScalar(lerp(1,0.1,t));
    },
    onDone:function(){removeFromScene(mesh);}
  });
  ghostHop(slot);
  spawnCoinFly(worldPos,document.getElementById('coins-display'));
  spawnParticles(worldPos.x,worldPos.y+0.5,worldPos.z,0xffd700);
  coins+=earned; updateCoinsUI(); saveGame();
  showFloatLabel3D('+'+earned+'🪙',worldPos);
  showToast('🎉 '+ghost.name+' 收到 '+ITEMS[ghost.tier-1].emoji+'，给了你 '+earned+' 金币！');
  ghost.state='waiting'; renderGhosts();
  setTimeout(function(){
    ghosts[slot]=makeGhost(slot); renderGhosts();
    var nc=document.getElementById('ghost-'+slot);
    if(nc){nc.classList.add('ghost-fly-in');setTimeout(function(){nc.classList.remove('ghost-fly-in');},600);}
  },900);
}

// ═══════════════════════════════════════════════════════════
//  SHOP SHELF
// ═══════════════════════════════════════════════════════════
function shelfEarningsPerMin(){
  var total=0;
  shelf.forEach(function(s){if(s) total+=ITEMS[s.tier-1].orderReward/SHELF_RATE;});
  return total;
}
function tickShelfEarnings(nowMs){
  if(lastTickMs===0){lastTickMs=nowMs;return;}
  var elapsed=(nowMs-lastTickMs)/60000;
  lastTickMs=nowMs;
  var earned=shelfEarningsPerMin()*elapsed;
  if(earned>0){pendingCoins+=earned;renderShopUI();}
}
function shelveSelected(){
  if(!selected){showToast('👆 先点棋盘上一件货，再点"上架"！');return;}
  var r=selected.r,c=selected.c,cell=board[r][c]; if(!cell) return;
  var slotIdx=-1;
  for(var i=0;i<shelfSize;i++){if(!shelf[i]){slotIdx=i;break;}}
  if(slotIdx===-1){showToast('🏪 货架已满！');return;}
  var mesh=cell.mesh; board[r][c]=null; clearSelRing();selected=null;
  addTween({duration:0.3,ease:'out',
    update:function(t){mesh.scale.setScalar(lerp(1,0,t));mesh.position.y+=0.05;},
    onDone:function(){removeFromScene(mesh);}
  });
  shelf[slotIdx]={tier:cell.tier}; renderShopUI(); saveGame();
  showToast('🏪 '+ITEMS[cell.tier-1].emoji+ITEMS[cell.tier-1].name+' 已上架！每分钟+'+
    (ITEMS[cell.tier-1].orderReward/SHELF_RATE).toFixed(1)+'🪙');
}
function unshelve(slotIdx){
  if(!shelf[slotIdx]) return;
  var target=null;
  for(var r=0;r<ROWS&&!target;r++) for(var c=0;c<COLS&&!target;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c)) target={r:r,c:c};
  if(!target){showToast('棋盘没有空格，无法下架！');return;}
  var tier=shelf[slotIdx].tier; shelf[slotIdx]=null;
  placeItemMesh(target.r,target.c,tier,true); renderShopUI(); saveGame();
  showToast(ITEMS[tier-1].emoji+' 已下架回棋盘');
}
function collectShelfCoins(){
  var amount=Math.floor(pendingCoins);
  if(amount<=0){showToast('💤 还没有积累的收益，等一会儿再来收！');return;}
  coins+=amount; pendingCoins-=amount; updateCoinsUI(); renderShopUI(); saveGame();
  showToast('💰 收到货架收益 +'+amount+' 金币！');
}

// ── render shop panel ──────────────────────────────────────
function renderShopUI(){
  var panel=document.getElementById('shop-panel'); if(!panel) return;
  var perMin=shelfEarningsPerMin().toFixed(1);
  var pending=Math.floor(pendingCoins);
  var lockedLeft=lockedCells.size;
  var slotsHtml='';
  for(var i=0;i<shelfSize;i++){
    var item=shelf[i];
    if(item){
      var def=ITEMS[item.tier-1],rpm=(def.orderReward/SHELF_RATE).toFixed(1);
      slotsHtml+='<div class="shelf-slot occupied tier-'+def.tier+'" data-shelf-idx="'+i+'" title="点击下架">'+
        '<div class="shelf-emoji">'+def.emoji+'</div>'+
        '<div class="shelf-rpm">+'+rpm+'/min</div></div>';
    } else {
      slotsHtml+='<div class="shelf-slot empty" data-shelf-idx="'+i+'"><span class="shelf-empty-label">空货架</span></div>';
    }
  }
  panel.innerHTML=
    '<div class="shop-header"><span class="shop-title">🏪 闹鬼小店</span><span class="shop-rpm">⏱ '+perMin+'/min</span></div>'+
    '<div class="shelf-grid">'+slotsHtml+'</div>'+
    '<div class="shop-actions">'+
      '<button class="btn btn-gold btn-sm" id="btn-shelve">📦 上架选中</button>'+
      '<button class="btn btn-orange btn-sm" id="btn-collect"'+(pending>0?'':' disabled')+'>💰 收钱'+(pending>0?' +'+pending+'🪙':'')+'</button>'+
    '</div>'+
    '<div class="shop-spend">'+
      '<button class="btn btn-ghost btn-sm" id="btn-buy-item">🛒 买货 ('+BUY_PRICES[0]+'🪙起)</button>'+
      '<button class="btn btn-ghost btn-sm" id="btn-unlock-cell"'+(lockedLeft>0?'':' disabled hidden')+'>🔓 解锁格('+unlockCost+'🪙)'+(lockedLeft>0?' ×'+lockedLeft:'')+'</button>'+
      '<button class="btn btn-ghost btn-sm" id="btn-expand-shelf">➕ 扩货架 ('+shelfExpandCost+'🪙)</button>'+
    '</div>';
  document.querySelectorAll('.shelf-slot.occupied').forEach(function(el){
    el.addEventListener('pointerdown',function(e){e.stopPropagation();unshelve(parseInt(el.dataset.shelfIdx));});
  });
  document.getElementById('btn-shelve').addEventListener('pointerdown',function(e){e.stopPropagation();shelveSelected();});
  document.getElementById('btn-collect').addEventListener('pointerdown',function(e){e.stopPropagation();collectShelfCoins();});
  document.getElementById('btn-buy-item').addEventListener('pointerdown',function(e){e.stopPropagation();buyItem();});
  var ub=document.getElementById('btn-unlock-cell');
  if(ub) ub.addEventListener('pointerdown',function(e){e.stopPropagation();unlockCell();});
  document.getElementById('btn-expand-shelf').addEventListener('pointerdown',function(e){e.stopPropagation();expandShelf();});
}

// ═══════════════════════════════════════════════════════════
//  COIN SPENDING
// ═══════════════════════════════════════════════════════════
function buyItem(){
  var price=BUY_PRICES[0];
  if(coins<price){showToast('💸 金币不够！需要 '+price+' 🪙，你只有 '+coins+' 🪙');return;}
  var target=null;
  for(var r=0;r<ROWS&&!target;r++) for(var c=0;c<COLS&&!target;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c)) target={r:r,c:c};
  if(!target){showToast('棋盘没有空格，无法放入！');return;}
  coins-=price; updateCoinsUI();
  placeItemMesh(target.r,target.c,1,true); saveGame();
  showToast('🛒 花了 '+price+' 🪙，买入一个 '+ITEMS[0].emoji+ITEMS[0].name+'！');
  renderShopUI();
}
function unlockCell(){
  if(lockedCells.size===0){showToast('所有格子都已解锁！');return;}
  if(coins<unlockCost){showToast('💸 金币不够！解锁需要 '+unlockCost+' 🪙，你只有 '+coins+' 🪙');return;}
  var key=Array.from(lockedCells)[0]; lockedCells.delete(key);
  coins-=unlockCost; unlockCost*=2;
  updateCoinsUI(); updateTileLockedVisuals(); renderShopUI(); saveGame();
  var parts=key.split(',');
  showToast('🔓 解锁了格子 ('+parts[0]+','+parts[1]+')！下次解锁需要 '+unlockCost+' 🪙');
}
function expandShelf(){
  if(shelfSize>=12){showToast('货架已扩到最大 12 格！');return;}
  if(coins<shelfExpandCost){showToast('💸 金币不够！扩货架需要 '+shelfExpandCost+' 🪙，你只有 '+coins+' 🪙');return;}
  coins-=shelfExpandCost; shelfExpandCost*=2; shelfSize+=2;
  shelf.push(null,null);
  updateCoinsUI(); renderShopUI(); saveGame();
  showToast('➕ 货架扩大到 '+shelfSize+' 格！下次扩展需要 '+shelfExpandCost+' 🪙');
}

// ═══════════════════════════════════════════════════════════
//  CANVAS CLICK
// ═══════════════════════════════════════════════════════════
function canvasNDC(e){
  var rect=renderer.domElement.getBoundingClientRect();
  return {x:((e.clientX-rect.left)/rect.width)*2-1, y:-((e.clientY-rect.top)/rect.height)*2+1};
}
function onCanvasPointerDown(e){
  e.preventDefault(); if(mergeInProgress) return;
  var ndc=canvasNDC(e); ndcPointer.set(ndc.x,ndc.y);
  raycaster.setFromCamera(ndcPointer,camera);
  var iHits=raycaster.intersectObjects(itemGroup.children,true);
  if(iHits.length>0){
    var obj=iHits[0].object;
    while(obj&&obj.userData.r===undefined) obj=obj.parent;
    if(obj&&obj.userData.r!==undefined){onItemClick(obj.userData.r,obj.userData.c);return;}
  }
  var tHits=raycaster.intersectObjects(tileMeshes,false);
  if(tHits.length>0) onTileClick(tHits[0].object.userData.r,tHits[0].object.userData.c);
}
function onItemClick(r,c){
  var cell=board[r][c]; if(!cell) return;
  if(!selected){selected={r:r,c:c};showSelRing(r,c);bounceScale(cell.mesh,1.15,0.18);return;}
  if(selected.r===r&&selected.c===c){selected=null;clearSelRing();return;}
  var sel=board[selected.r][selected.c];
  if(sel&&sel.tier===cell.tier){doMerge(selected.r,selected.c,r,c);}
  else{selected={r:r,c:c};showSelRing(r,c);bounceScale(cell.mesh,1.12,0.18);}
}
function onTileClick(r,c){
  if(lockedCells.has(r+','+c)){showToast('🔒 这个格子被锁住了！花 '+unlockCost+' 🪙 解锁。');return;}
  if(board[r][c]){onItemClick(r,c);return;}
  clearSelRing();selected=null; placeTrayItem(r,c);
}

// ═══════════════════════════════════════════════════════════
//  PLACE FROM TRAY
// ═══════════════════════════════════════════════════════════
function placeTrayItem(r,c){
  if(board[r][c]) return;
  ensureTray();
  var tier=trayQueue.shift(); ensureTray();
  placeItemMesh(r,c,tier,true); updateTrayUI(); flashTile(r,c); saveGame();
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
  if(!a||!b||a.tier!==b.tier) return;
  if(a.tier>=8){showToast('🌟 金南瓜已经是顶级了，不能再合！');clearSelRing();selected=null;return;}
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
      showFloatLabel3D('+'+earned+'🪙',p2);
      showToast('✨ '+ITEMS[a.tier-1].emoji+'+'+ITEMS[a.tier-1].emoji+' → '+ITEMS[newTier-1].emoji+' '+ITEMS[newTier-1].name+'！+'+earned+'金币');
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
  for(var r=0;r<ROWS;r++) for(var c=0;c<COLS;c++)
    if(!board[r][c]&&!lockedCells.has(r+','+c)) empties++;
  if(empties>0) return;
  for(var r=0;r<ROWS;r++) for(var c=0;c<COLS;c++){
    var t=board[r][c]?board[r][c].tier:null; if(!t) continue;
    if(c+1<COLS&&board[r][c+1]&&board[r][c+1].tier===t) return;
    if(r+1<ROWS&&board[r+1][c]&&board[r+1][c].tier===t) return;
  }
  showModal('👻 棋盘满了！','没有可合成的对子了。\n最终金币：'+coins+'🪙');
}

// ═══════════════════════════════════════════════════════════
//  IDLE ANIMATIONS
// ═══════════════════════════════════════════════════════════
function tickIdle(dt){
  idleT+=dt;
  itemGroup.traverse(function(mesh){
    if(!mesh.isMesh||mesh.userData.type!=='item') return;
    var r=mesh.userData.r,c=mesh.userData.c; if(r===undefined) return;
    var cell=board[r]&&board[r][c];
    if(!cell||cell.mesh!==mesh) return;
    var base=cellPos(r,c);
    mesh.position.y=base.y+itemH(cell.tier)/2+Math.sin(idleT*1.2+r*0.7+c*0.5)*0.025;
  });
  if(selRing) selRing.scale.setScalar(1+Math.sin(idleT*4)*0.08);
}

// ═══════════════════════════════════════════════════════════
//  RENDER LOOP
// ═══════════════════════════════════════════════════════════
function animate(now){
  requestAnimationFrame(animate);
  var dt=Math.min((now-lastTime)/1000,0.1); lastTime=now;
  curPX+=(tgtPX-curPX)*0.05; curPZ+=(tgtPZ-curPZ)*0.05;
  camera.position.set(curPX*1.5,CAM_DIST*0.8+curPZ*0.5,CAM_DIST*0.9);
  camera.lookAt(0,0,0);
  animQueue=animQueue.filter(function(tw){return !tw.update(dt);});
  tickIdle(dt); tickGhostFloat(dt); tickShelfEarnings(now);
  renderer.render(scene,camera);
}

// ═══════════════════════════════════════════════════════════
//  UI HELPERS
// ═══════════════════════════════════════════════════════════
function updateCoinsUI(){document.getElementById('coin-count').textContent=coins;}
function showToast(msg){
  var container=document.getElementById('toast-container');
  while(container.children.length>=3) container.removeChild(container.lastChild);
  var el=document.createElement('div'); el.className='toast'; el.textContent=msg;
  container.prepend(el); setTimeout(function(){el.remove();},2600);
}
function showFloatLabel3D(text,worldPos){
  var v=worldPos.clone().project(camera);
  var rect=renderer.domElement.getBoundingClientRect();
  var sx=(v.x*0.5+0.5)*rect.width+rect.left;
  var sy=(-v.y*0.5+0.5)*rect.height+rect.top;
  var el=document.createElement('div'); el.className='float-label';
  el.textContent=text; el.style.left=sx+'px'; el.style.top=sy+'px';
  document.body.appendChild(el); setTimeout(function(){el.remove();},1300);
}
function showOfflineModal(offlineMins, earned){
  var h = Math.floor(offlineMins / 60);
  var m = Math.floor(offlineMins % 60);
  var timeStr = h > 0 ? h+'小时'+m+'分' : m+'分钟';
  var el = document.getElementById('offline-overlay');
  document.getElementById('offline-time').textContent   = '你离开了 '+timeStr;
  document.getElementById('offline-earned').textContent = '小店赚了 +'+earned+' 🪙';
  document.getElementById('offline-btn').onclick = function(){
    coins += earned;
    updateCoinsUI();
    renderShopUI();
    saveGame();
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

// ═══════════════════════════════════════════════════════════
//  THREE.JS INIT
// ═══════════════════════════════════════════════════════════
function initThree(){
  var wrapper=document.getElementById('canvas-wrapper');
  var W=wrapper.clientWidth||320, H=wrapper.clientHeight||W;
  var rW=W>10?W:320, rH=H>10?H:320;
  renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'default'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(rW,rH);
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x1a1033);
  wrapper.appendChild(renderer.domElement);
  scene=new THREE.Scene(); scene.fog=new THREE.FogExp2(0x1a1033,0.08);
  camera=new THREE.PerspectiveCamera(45,rW/(rH||rW),0.1,100);
  camera.position.set(0,CAM_DIST*0.8,CAM_DIST*0.9); camera.lookAt(0,0,0);
  scene.add(new THREE.AmbientLight(0x4b2080,0.6));
  var key=new THREE.DirectionalLight(0xffe8c0,1.2);
  key.position.set(5,10,6); key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.camera.left=-8;key.shadow.camera.right=8;
  key.shadow.camera.top=8;key.shadow.camera.bottom=-8;
  key.shadow.camera.near=0.5;key.shadow.camera.far=40;
  scene.add(key);
  var pt=new THREE.PointLight(0xff8c1a,1.4,20); pt.position.set(-3,4,3); scene.add(pt);
  var rim=new THREE.DirectionalLight(0x3030cc,0.4); rim.position.set(-5,2,-4); scene.add(rim);
  var tileGeo=new THREE.BoxGeometry(TILE_SIZE,0.12,TILE_SIZE);
  var bx=-((COLS-1)*CELL)/2, bz=-((ROWS-1)*CELL)/2;
  for(var r=0;r<ROWS;r++) for(var c=0;c<COLS;c++){
    var tile=new THREE.Mesh(tileGeo,
      new THREE.MeshStandardMaterial({color:0x2c1c55,roughness:0.7,metalness:0.2}));
    tile.position.set(bx+c*CELL,BOARD_Y-0.06,bz+r*CELL);
    tile.receiveShadow=true; tile.userData={type:'tile',r:r,c:c};
    scene.add(tile); tileMeshes.push(tile);
  }
  itemGroup=new THREE.Group(); scene.add(itemGroup);
  raycaster=new THREE.Raycaster(); ndcPointer=new THREE.Vector2();
  renderer.domElement.addEventListener('pointerdown',onCanvasPointerDown,{passive:false});
  document.addEventListener('pointermove',function(e){
    tgtPX=(e.clientX/innerWidth-0.5)*0.8; tgtPZ=(e.clientY/innerHeight-0.5)*0.6;
  });
  window.addEventListener('resize',function(){
    var nW=wrapper.clientWidth||320,nH=wrapper.clientHeight||nW;
    renderer.setSize(nW,nH); camera.aspect=nW/(nH||nW); camera.updateProjectionMatrix();
  });
}

// ═══════════════════════════════════════════════════════════
//  GAME INIT  (fresh start, no save)
// ═══════════════════════════════════════════════════════════
function initGame(){
  board=newBoard(); itemGroup.clear(); clearSelRing();
  selected=null;animQueue=[];mergeInProgress=false;
  coins=0;trayQueue=[];pendingCoins=0;lastTickMs=0;
  shelf=[];shelfSize=4;unlockCost=50;shelfExpandCost=100;
  for(var i=0;i<shelfSize;i++) shelf.push(null);
  lockedCells=new Set();
  LOCKED_CELLS.forEach(function(rc){lockedCells.add(rc[0]+','+rc[1]);});
  updateCoinsUI(); updateTileLockedVisuals();
  placeItemMesh(0,0,1,false); placeItemMesh(0,2,1,false); placeItemMesh(1,1,2,false);
  ensureTray(); updateTrayUI();
  ghosts=[];
  for(var i=0;i<NUM_GHOSTS;i++) ghosts.push(makeGhost(i));
  renderGhosts(); renderShopUI();
  clearSave();   // wipe any old save so restart is truly fresh
}

// ═══════════════════════════════════════════════════════════
//  BOOTSTRAP
// ═══════════════════════════════════════════════════════════
function showFallback(msg){
  document.getElementById('canvas-wrapper').innerHTML=
    '<div style="padding:20px;text-align:center;color:#9980cc;font-size:13px;line-height:1.6">'+
    '⚠️ '+msg+'<br>请用 Chrome 或 Safari 打开。</div>';
}

function startGame(){
  try{
    initThree();

    // Try to restore a saved game
    var result = loadGame();
    var restored = result.ok;

    if(!restored){
      // Fresh game: preset items + locked cells
      board=newBoard();
      lockedCells=new Set();
      LOCKED_CELLS.forEach(function(rc){lockedCells.add(rc[0]+','+rc[1]);});
      placeItemMesh(0,0,1,false); placeItemMesh(0,2,1,false); placeItemMesh(1,1,2,false);
      shelf=[]; for(var i=0;i<shelfSize;i++) shelf.push(null);
    }
    // Always sync coin display (covers both restored and fresh paths)
    updateCoinsUI();

    updateTileLockedVisuals();
    ensureTray(); updateTrayUI();
    ghosts=[];
    for(var i=0;i<NUM_GHOSTS;i++) ghosts.push(makeGhost(i));
    renderGhosts(); renderShopUI();

    // ── Offline earnings ──────────────────────────────────
    if(restored && result.lastSeen > 0){
      var offlineMs  = Date.now() - result.lastSeen;
      var offlineMins = offlineMs / 60000;
      var cappedMins  = Math.min(offlineMins, 480); // 8 hours max
      var rpm = shelfEarningsPerMin();
      var offlineEarned = Math.floor(rpm * cappedMins);
      if(offlineMins >= 1 && rpm > 0 && offlineEarned > 0){
        showOfflineModal(offlineMins, offlineEarned);
      }
    }

    requestAnimationFrame(function(t){lastTime=t;animate(t);});
  } catch(e){
    console.error('Game init failed:',e);
    showFallback('3D 初始化失败：'+e.message);
  }
}

// Save before tab closes
window.addEventListener('beforeunload',saveGame);

if(document.readyState==='complete'){
  startGame();
} else {
  window.addEventListener('load',startGame);
}

document.getElementById('btn-restart').addEventListener('click',function(){
  hideModal(); initGame();
});
