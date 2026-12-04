var GAME_COPY={
  en:{
    title:'Haunted Shop', pageTitle:'Merge-2 Haunted Shop', switchLanguage:'Switch to Chinese',
    coins:'Coins', mute:'Mute', resetView:'Reset view', trayCurrent:'Up now', trayNext:'Next',
    raidBanner:'Night raid! Imps incoming!', decreeTitle:'Daily Decree',
    decreeIntro:'Choose a perk for this run.',
    harvest:['Bountiful Supplies','4 extra workshop coins after each wave'],
    hospitality:['Warm Welcome','Order rewards +20%'],
    expansion:['Room to Grow','Unlock and expansion costs −30%'],
    rush:['Quick Turnover','New guest after a served order: 0.9 s → 0.72 s'],
    welcomeBack:'Welcome back!', claim:'Claim', gameOver:'Game over', playAgain:'Play again',
    noPairs:'The board is full, and there are no matching pairs.',
    boardFull:coins=>`No matching pairs left.\nFinal coins: ${coins}`,
    offlineTime:(h,m)=>`You were away for ${h ? h+'h ' : ''}${m}m.`,
    offlineEarned:n=>`Your shop earned ${n} coins while you were away.`,
    items:['Candle','Pumpkin','Bat Candy','Ghost Cookie',"Witch's Potion",'Haunted Lantern','Skull Cake','Golden Pumpkin'],
    waiting:'Waiting…', vipName:name=>`VIP ${name}`, seconds:n=>`${n}s`,
    orderSummary:(name,tier,reward)=>`${name} wants ${itemName(tier)}. Reward: ${reward} workshop coins.`,
    vipLeft:'The VIP had to leave. Catch the next one!',
    pickOrder:'Select an item to fill the order.',
    wrongOrder:(name,want,got)=>`${ghostName(name)} wants ${itemName(want)}, not ${itemName(got)}.`,
    vipServed:n=>`VIP order filled! +${n} workshop coins.`,
    orderServed:(name,tier,n)=>`${name} got their ${itemName(tier)}. +${n} workshop coins!`,
    pickShelf:'Select an item to put on the shelf.',
    shelfFull:'All shelf slots are full.',
    stocked:tier=>`${itemName(tier)} is now on the shelf.`,
    noRoom:'There’s no room on the board.',
    returned:tier=>`${itemName(tier)} is back on the board.`,
    nothingToCollect:'No shelf income to collect yet.',
    collected:n=>`You collected ${n} coins from the shelves.`,
    shopTitle:'Shop Shelves', emptyShelf:'Empty', perMinute:n=>`+${n}/min`,
    stock:'Stock', collect:'Collect', buy:'Buy', unlock:'Unlock', expand:'Expand',
    buyPoor:n=>`You need ${n} coins to buy a Candle.`,
    bought:n=>`You bought a Candle for ${n} coins.`,
    unlockedAll:'Every tile is already unlocked.',
    unlockPoor:n=>`You need ${n} workshop coins to unlock a tile.`,
    unlocked:'Tile unlocked!',
    shelfMax:'The shop already has all 12 shelf slots.',
    expandPoor:n=>`You need ${n} workshop coins to expand the shelves.`,
    expanded:n=>`The shop now has ${n} shelf slots.`,
    theft:'An imp slipped inside and stole 20 coins!',
    imp:n=>`Imp ${n}`, impHealth:n=>`${n} health`,
    raidStart:(wave,count)=>`Wave ${wave}: ${count} imps are headed for the shop!`,
    pickDefense:'Select an item to fend off the imp.',
    repelled:'You drove off an imp!',
    impHit:n=>`The imp took 1 damage and has ${n} health left.`,
    raidEnd:(count,reward)=>`Shop defended! ${count} ${count===1?'imp':'imps'} driven off. You earned ${reward} coins.`,
    tileLocked:n=>`This tile is locked. Unlock it for ${n} workshop coins.`,
    maxTier:'Golden Pumpkin is already the highest tier.',
    merged:(from,to)=>`2 × ${itemName(from)} → ${itemName(to)}!`,
    fallback:'The 3D board couldn’t load. Try opening the game in Chrome or Safari.'
  },
  zh:{
    title:'闹鬼小店', pageTitle:'闹鬼小店 · 合成游戏', switchLanguage:'切换到英文',
    coins:'金币', mute:'静音', resetView:'重置视角', trayCurrent:'放这个', trayNext:'下一个',
    raidBanner:'夜袭来临！捣蛋鬼要来了！', decreeTitle:'领主法令',
    decreeIntro:'选择一项本局加成。',
    harvest:['丰收令','每波结束后额外获得 4 工坊币'],
    hospitality:['厚待令','订单奖励 +20%'],
    expansion:['开拓令','解锁与扩格费用 −30%'],
    rush:['急行令','交单后新顾客到达：0.9 秒 → 0.72 秒'],
    welcomeBack:'欢迎回来！', claim:'领取', gameOver:'游戏结束', playAgain:'再玩一次',
    noPairs:'棋盘满了，没有可合成的对子！',
    boardFull:coins=>`没有可合成的对子了。\n最终金币：${coins}`,
    offlineTime:(h,m)=>`你离开了 ${h ? h+' 小时 ' : ''}${m} 分钟。`,
    offlineEarned:n=>`小店在你离开时赚了 ${n} 金币。`,
    items:['蜡烛','南瓜','蝙蝠糖','幽灵饼干','女巫药水','闹鬼灯笼','骷髅蛋糕','金南瓜'],
    waiting:'等待中…', vipName:name=>`贵宾 ${name}`, seconds:n=>`${n}秒`,
    orderSummary:(name,tier,reward)=>`${name} 想要${itemName(tier)}，奖励 ${reward} 工坊币。`,
    vipLeft:'贵宾离开了，下次要快一点！',
    pickOrder:'请先选中要交付的物品。',
    wrongOrder:(name,want,got)=>`${ghostName(name)} 要的是${itemName(want)}，不是${itemName(got)}！`,
    vipServed:n=>`贵宾满意！获得 ${n} 工坊币！`,
    orderServed:(name,tier,n)=>`${name} 收到了${itemName(tier)}！获得 ${n} 工坊币。`,
    pickShelf:'请先选中要上架的物品。',
    shelfFull:'货架已满！',
    stocked:tier=>`${itemName(tier)}已上架！`,
    noRoom:'棋盘没有空格了！',
    returned:tier=>`${itemName(tier)}已下架回棋盘。`,
    nothingToCollect:'还没有积累的货架收益。',
    collected:n=>`收到货架收益 ${n} 金币！`,
    shopTitle:'小店货架', emptyShelf:'空货架', perMinute:n=>`+${n} / 分`,
    stock:'上架', collect:'收钱', buy:'买货', unlock:'解锁', expand:'扩货架',
    buyPoor:n=>`你需要 ${n} 金币才能买一支蜡烛。`,
    bought:n=>`花了 ${n} 金币，买入蜡烛！`,
    unlockedAll:'所有格子都已解锁！',
    unlockPoor:n=>`你需要 ${n} 工坊币才能解锁格子。`,
    unlocked:'解锁了格子！',
    shelfMax:'货架已扩到最大 12 格！',
    expandPoor:n=>`你需要 ${n} 工坊币才能扩建货架。`,
    expanded:n=>`货架扩大到 ${n} 格！`,
    theft:'捣蛋鬼溜进了小店，偷走了 20 金币！',
    imp:n=>`捣蛋鬼 ${n}`, impHealth:n=>`${n} 点生命`,
    raidStart:(wave,count)=>`第 ${wave} 波夜袭开始！共 ${count} 只捣蛋鬼！`,
    pickDefense:'请先选中防御用的物品。',
    repelled:'击退了捣蛋鬼！',
    impHit:n=>`捣蛋鬼受到 1 点伤害，还剩 ${n} 点生命！`,
    raidEnd:(count,reward)=>`守住了小店！击退 ${count} 只捣蛋鬼，获得 ${reward} 金币！`,
    tileLocked:n=>`这个格子被锁住了！花 ${n} 工坊币解锁。`,
    maxTier:'金南瓜已经是顶级了，不能再合！',
    merged:(from,to)=>`${itemName(from)} ×2 → ${itemName(to)}！`,
    fallback:'无法加载 3D 棋盘，请试试用 Chrome 或 Safari 打开游戏。'
  }
};

var LANGUAGE_KEY='haunted-shop-language',language='en';
try{if(localStorage.getItem(LANGUAGE_KEY)==='zh')language='zh';}catch(e){}

function text(key,...args){
  var line=GAME_COPY[language][key];
  return typeof line==='function'?line(...args):line;
}
function itemName(tier){return text('items')[tier-1];}
function ghostName(ghost){return ghost.isVIP?text('vipName',ghost.name):ghost.name;}

var copyArgs=new WeakMap();
function setCopy(el,key,...args){
  el.dataset.copy=key;copyArgs.set(el,args);el.textContent=text(key,...args);
}
function applyPageCopy(){
  document.documentElement.lang=language==='zh'?'zh-CN':'en';
  document.title=text('pageTitle');
  document.querySelectorAll('[data-copy]').forEach(function(el){
    el.textContent=text(el.dataset.copy,...(copyArgs.get(el)||[]));
  });
  document.querySelectorAll('[data-copy-label]').forEach(function(el){
    el.setAttribute('aria-label',text(el.dataset.copyLabel));
  });
  document.querySelectorAll('[data-copy-title]').forEach(function(el){
    el.title=text(el.dataset.copyTitle);
  });
}
