var HauntedShop=(function(){
  function product(category,id,price,stars,icon){
    return {category:category,id:id,price:price,stars:stars,icon:icon};
  }
  var catalog={
    cursor:[product('cursor','ghost',0,0,'ghost'),product('cursor','pumpkin',200,0,'pumpkin'),
      product('cursor','bat',300,0,'bat'),product('cursor','pointed',500,0,'hat')],
    board:[product('board','violet',0,0,'board'),product('board','blood',300,10,'board'),
      product('board','gold',500,0,'board'),product('board','green',800,15,'board')],
    ghosts:[product('ghosts','plain',0,0,'ghost'),product('ghosts','hat',300,0,'hat'),
      product('ghosts','crown',500,0,'crown'),product('ghosts','jack',800,20,'pumpkin')],
    pieces:[product('pieces','classic',0,0,'pumpkin'),product('pieces','neon',500,0,'pumpkin'),
      product('pieces','retro',1000,25,'pumpkin')],
    items:[product('items','hammer',50,0,'hammer'),product('items','shuffle',80,0,'shuffle'),
      product('items','rainbow',150,0,'rainbow'),product('items','time',100,0,'time'),
      product('items','moves',100,0,'moves')]
  };
  var tabs=Object.keys(catalog),cosmetics=tabs.slice(0,-1),byId=Object.create(null);
  tabs.forEach(function(tab){catalog[tab].forEach(function(item){byId[item.id]=item;});});

  function read(data){
    var equipped={},inventory={},savedOwned=Array.isArray(data.owned)?data.owned:[];
    var owned=savedOwned.filter(function(id,i){
      var item=byId[id];
      return item&&item.price>0&&item.category!=='items'&&savedOwned.indexOf(id)===i;
    });
    cosmetics.forEach(function(tab){
      var base=catalog[tab][0].id,skin=data.equipped?.[tab];
      owned.push(base);
      equipped[tab]=catalog[tab].some(function(item){return item.id===skin&&owned.includes(skin);})?skin:base;
    });
    catalog.items.forEach(function(item){
      var count=data.inventory?.[item.id];
      inventory[item.id]=Number.isSafeInteger(count)&&count>0?count:0;
    });
    return {owned:owned,equipped:equipped,inventory:inventory};
  }
  function offer(state,item,coins,stars){
    if(state.equipped[item.category]===item.id)return 'shopEquipped';
    if(state.owned.includes(item.id))return 'shopEquip';
    if(stars<item.stars)return 'shopStars';
    return coins>=item.price?'shopBuy':'shopPoor';
  }
  function totalStars(stars){
    return Object.values(stars).reduce(function(total,count){return total+count;},0);
  }
  function mergeTier(a,b){
    if(a===b)return a||null;
    return (a===0||b===0)&&Math.max(a,b)<8?Math.max(a,b):null;
  }
  function blitzPayout(score,best){
    var base=Math.floor(score/10),bonus=score>best?100:0;
    return {base:base,bonus:bonus,total:base+bonus};
  }

  var paths={
    ghost:'<path d="M4 18V9a8 8 0 0 1 16 0v9l-4-2-4 3-4-3z" fill="#eee1ff"/><path d="M9 9h.01m6 0h.01"/>',
    pumpkin:'<path d="M11 6l2-3m-1 4c-8-4-13 4-7 11 3 2 11 2 14 0 6-7 1-15-7-11z" fill="#f9a047"/><path d="M6 11l2-1m8 0 2 1M8 15l4 2 4-2"/>',
    bat:'<path d="M2 5c2 2 4 3 7 3l1-4 2 3 2-3 1 4c3 0 5-1 7-3l-1 10-4-2-5 6-5-6-4 2z" fill="#bd9ae4"/><path d="M10 10h.01m4 0h.01"/>',
    hat:'<path d="M5 15 12 3l6 3-4 2 5 7 3 2c-2 4-18 4-20 0z" fill="#b885df"/><path d="M6 14c2 2 10 2 12 0" stroke="#ffdf90" fill="none"/>',
    crown:'<path d="m3 6 5 5 4-6 4 6 5-5-2 12H5z" fill="#ffd473"/><path d="M6 15h12"/>',
    board:'<path d="M3 4h18v16H3z" fill="currentColor"/><path d="M9 4v16m6-16v16M3 9h18M3 15h18"/>',
    hammer:'<path d="m10 10 4 3-7 8-3-2z" fill="#e99a64"/><path d="m5 4 4-3 10 8-4 5z" fill="#bba9d8"/>',
    shuffle:'<path d="M3 6h3c4 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c4 0 7-12 12-12h3m-3-3 3 3-3 3" fill="none" stroke="#deb5ff"/>',
    rainbow:'<path d="m12 2 9 10-9 10L3 12z" fill="#e993dc"/><path d="m3 12 9-2 9 2-9 10z" fill="#8ce7d1"/><path d="m12 2 2 11-2 9-2-9z" fill="#ffe290"/>',
    time:'<circle cx="11" cy="12" r="8" fill="#91dec8"/><path d="M11 7v5l3 2m3-11h4m-2-2v4" fill="none"/>',
    moves:'<path d="M4 5h12v15H4z" fill="#e8bd85"/><path d="M8 9h4m-4 4h4m-4 4h4m5-7h5m-2.5-2.5v5"/>'
  };
  function svg(icon,decorative){
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"'+
      (decorative?' aria-hidden="true" focusable="false"':'')+
      ' stroke="#2b2032" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[icon]+'</svg>';
  }
  function cursor(id){
    if(id==='ghost'||id==='pumpkin')return 'url("vendor/assets/cursor-'+id+'.svg") '+(id==='ghost'?'4 2':'3 2');
    return 'url("data:'+'image/svg+xml,'+encodeURIComponent(svg(byId[id].icon,false))+'") 3 4';
  }
  return {catalog:catalog,tabs:tabs,byId:byId,read:read,offer:offer,totalStars:totalStars,
    mergeTier:mergeTier,blitzPayout:blitzPayout,icon:function(id){return svg(id,true);},cursor:cursor};
})();

Object.assign(GAME_COPY.en,{
  shopOpen:'Shop',shopClose:'Close shop',shopCursor:'Cursor',shopBoard:'Board',shopGhosts:'Ghosts',shopPieces:'Pieces',shopItems:'Items',
  shopStarsTotal:n=>`${n} ${n===1?'star':'stars'}`,shopCoinsTotal:n=>`${n} coins`,
  shopPrice:n=>`${n} coins`,shopRequire:n=>`Requires ${n} stars`,shopBuy:'Buy',shopPoor:'Need more coins',shopStars:'Locked',
  shopOwn:'Owned',shopEquip:'Equip',shopEquipped:'Equipped',shopStock:n=>`In stock: ${n}`,
  shopBought:name=>`${name} added to your collection.`,shopRestocked:(name,n)=>`${name} purchased. In stock: ${n}.`,
  shopWorn:name=>`Equipped: ${name}.`,toolUse:(name,n)=>`Use ${name} (${n} in stock)`,
  toolBuy:(name,n)=>`Buy ${name} for ${n} coins`,toolCancel:name=>`Cancel ${name}`,
  hammerAim:'Select a piece to smash.',rainbowAim:'Select an open tile for the rainbow piece.',
  hammerDone:'Piece smashed.',shuffleDone:'Board shuffled.',rainbowDone:'Rainbow piece placed.',
  timeDone:'+10 seconds',movesDone:'+5 moves',shuffleEmpty:'There aren’t enough different pieces to shuffle.',
  rainbowOnly:'Merge a rainbow piece with a regular piece first.',
  rainbowMerged:(from,to,n,blitz)=>`Rainbow + ${itemName(from)} → ${itemName(to)}. +${n} ${blitz?'points':'coins'}!`,
  blitzConversion:n=>`Score converted: +${n} coins`,blitzRecordCoins:n=>`New high score bonus: +${n} coins`,
  shopNames:{
    ghost:'Ghost',pumpkin:'Jack-o’-Lantern',bat:'Bat',pointed:'Witch Hat',violet:'Purple Night',blood:'Blood Moon Red',
    gold:'Pumpkin Gold',green:'Ghost Green',plain:'No Outfit',hat:'Witch Hat',crown:'Royal Crown',jack:'Pumpkin Head',
    classic:'Classic',neon:'Neon Glow',retro:'Vintage',hammer:'Hammer',shuffle:'Shuffle',rainbow:'Rainbow Piece',
    time:'+10 Seconds',moves:'+5 Moves'
  },
  toolDesc:{
    hammer:'Smash one piece to clear its tile.',shuffle:'Rearrange the pieces already on the board.',
    rainbow:'Place a wild piece that merges with any upgradable tier.',time:'Adds 10 seconds in Blitz.',
    moves:'Adds 5 moves in move-limited levels.'
  }
});
Object.assign(GAME_COPY.zh,{
  shopOpen:'商店',shopClose:'关闭商店',shopCursor:'鼠标',shopBoard:'棋盘',shopGhosts:'怪物',shopPieces:'棋子',shopItems:'道具',
  shopStarsTotal:n=>`${n} 颗星`,shopCoinsTotal:n=>`${n} 金币`,
  shopPrice:n=>`${n} 金币`,shopRequire:n=>`需要累计 ${n} 星`,shopBuy:'购买',shopPoor:'金币不足',shopStars:'未解锁',
  shopOwn:'已拥有',shopEquip:'装备',shopEquipped:'已装备',shopStock:n=>`持有：${n}`,
  shopBought:name=>`${name}已加入收藏。`,shopRestocked:(name,n)=>`已购买${name}，当前持有 ${n} 件。`,
  shopWorn:name=>`已装备：${name}。`,toolUse:(name,n)=>`使用${name}（持有 ${n} 件）`,
  toolBuy:(name,n)=>`花 ${n} 金币购买${name}`,toolCancel:name=>`取消使用${name}`,
  hammerAim:'选择要砸掉的棋子。',rainbowAim:'选择一个空格放置彩虹棋子。',
  hammerDone:'已砸掉棋子。',shuffleDone:'棋子已重新排列。',rainbowDone:'已放置彩虹棋子。',
  timeDone:'时间 +10 秒',movesDone:'步数 +5',shuffleEmpty:'棋盘上不同种类的棋子太少，无法洗牌。',
  rainbowOnly:'请先将彩虹棋子与普通棋子合成。',
  rainbowMerged:(from,to,n,blitz)=>`彩虹棋子 + ${itemName(from)} → ${itemName(to)}！获得 ${n} ${blitz?'分':'金币'}。`,
  blitzConversion:n=>`积分兑换：+${n} 金币`,blitzRecordCoins:n=>`破纪录奖励：+${n} 金币`,
  shopNames:{
    ghost:'幽灵',pumpkin:'南瓜灯',bat:'蝙蝠',pointed:'女巫帽',violet:'紫夜',blood:'血月红',
    gold:'南瓜金',green:'幽灵绿',plain:'原装',hat:'女巫帽',crown:'皇冠',jack:'南瓜头',
    classic:'经典',neon:'霓虹发光',retro:'复古',hammer:'锤子',shuffle:'洗牌',rainbow:'彩虹棋子',
    time:'+10 秒',moves:'+5 步'
  },
  toolDesc:{
    hammer:'砸掉一枚棋子，清空所在格。',shuffle:'重新排列棋盘上的非空格。',
    rainbow:'放入一枚万能棋子，可与任意未到顶级的棋子合成。',time:'限时挑战增加 10 秒。',
    moves:'有步数限制的关卡增加 5 步。'
  }
});
