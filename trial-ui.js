(async function(TD, Trial){
  const byId = id => document.getElementById(id);
  const copy = {
    title:['Workshop Trials','工坊试炼'], back:['Classic game','经典游戏'], controls:['Battle controls','战斗操作'],
    cards:['Phase cards','阶段卡'], boss:['Castle Boss','古堡首领'], plot:['Tower plot','塔位'], ledger:['Workshop ledger','工坊账本'],
    workshop:['Workshop','工坊币'], hp:['HP','生命'], wave:['Wave','波'], phase:['Phase','阶段'], choose:['Choose one card','选择一张阶段卡'],
    mark:['Mark a highlighted plot or tower','指定高亮的塔位或塔'], start:['Start wave','开始战斗'],
    pause:['Pause','暂停'], resume:['Resume','继续'], retry:['Retry trial','重开试炼'], shock:['Shock','冲击'],
    resultMenu:['Back to menu','返回菜单'], nextTrial:['Next trial','下一场试炼'], lost:['Trial failed','试炼失败'],
    won:['Trial cleared','试炼通关'], health:['The keeper fell','店主生命耗尽'], deadline:['Time expired before Wave 5 was resolved','时间耗尽，第 5 波尚未处理完'],
    bossLoss:['The Boss reached the shop','首领闯入了店铺'], tier:['T','T'], empty:['Empty','空位'], high:['High ground','高台'],
    sealed:['Dormant in Wave 6','第 6 波休眠'], pick:['Select a plot','选择塔位'], free:['Deploy','免费部署'],
    buy:['Buy','采购'], second:['Buy second','采购候补'], order:['Fill order','交单'], filled:['Filled','已交'],
    supply:['Queue','供货'], recycle:['Recycle · no refund','回收 · 不返币'], craft:['Make offering','合制供品'],
    offer:['Deliver','上供'], confirm:['Confirm','确认'], cancel:['Cancel','取消'],
    pair:['Select a second matching tower','选择另一座同阶塔'], blocked:['Action unavailable','此操作不可用'],
    base:['Phase supplies','阶段配给'], waves:['Wave supplies','波次补给'],
    webgl:['3D unavailable. Select tower plots from the list.','3D 不可用，请从列表选塔位。'],
    cleared:['Waves resolved','已处理波次'], kills:['Defeated','击杀'], leaks:['Escaped','漏怪'],
    chooseLanguage:['Switch to Chinese','切换到英文'], camera:['Camera controls','镜头控制'],
    zoomIn:['Zoom in','放大'], zoomOut:['Zoom out','缩小'], rotateView:['Rotate view','旋转视角'], resetView:['Reset view','重置视角'],
    fullscreen:['Fullscreen','全屏'], rotatePhone:['Rotate your phone','请旋转手机'],
    rotateCopy:['Turn your phone sideways to play. The battle clock is stopped.','横屏后即可继续，战斗已暂停计时。'],
    boxSelect:['Box select','框选'], targetOne:['target marked','个攻击目标'], targetCount:['targets marked','个攻击目标'],
    imp:['Imp','小鬼'], heavy:['Heavy ghost','胖鬼'], flying:['Flier','飞鬼'], elite:['Elite','精英'],
    lamppost:['Lamppost','路灯'], pumpkins:['Pumpkin pile','南瓜堆'], graves:['Gravestones','墓碑堆'],
    crate:['Crate','木箱'], altar:['Altar','祭坛'], cabin:['Abandoned hut','废弃小屋'],
    skeleton:['Skeleton','骷髅'], zombie:['Zombie','僵尸'], ghost:['Ghost','幽灵'],
    cat:['Black cat','黑猫'], scarecrow:['Scarecrow','稻草人'],
    raven:['Raven','乌鸦'], specter:['Specter','游魂'], vampire:['Vampire','吸血鬼'],
    possessed:['Possessed host','附身宿主'], reserving:['Possession windup','附身蓄势'],
    wasHost:['Immune to possession this wave','本波不会再附身'],
    wasted:['No eligible tower: this card has no effect.','没有可受益的塔：此卡无效果。']
  };
  const attack = [
    ['Flame · 1s cooldown','火苗 · 冷却 1 秒'],
    ['Wind · 80° · 1.3s slow · 4s cooldown','气流 · 80° · 减速 1.3 秒 · 冷却 4 秒'],
    ['Possess 5s / 7s cooldown · Peck / 1.6s cooldown','附身 5 秒 / 冷却 7 秒 · 啄击 / 冷却 1.6 秒'],
    ['Piercing bolt · 0.54 wide · 1.2s cooldown','穿透弹 · 宽 0.54 格 · 冷却 1.2 秒'],
    ['Poison · 5 ticks over 3s · 4.5s cooldown','毒雾 · 3 秒共 5 跳 · 冷却 4.5 秒'],
    ['3 pulses · 0.3/0.9/1.5s · 3s cooldown','3 跳光脉冲 · 0.3/0.9/1.5 秒 · 冷却 3 秒'],
    ['Skull toss · 1.15 blast radius · 2.5s cooldown','抛头 · 爆圈半径 1.15 格 · 冷却 2.5 秒'],
    ['Golden wind · 100° · 1.6s slow · 5.5s cooldown','金风 · 100° · 减速 1.6 秒 · 冷却 5.5 秒']
  ];
  const names = [['Graveyard','墓道三波'],['Castle','古堡七波'],['Highway','公路限时']];
  const threats = [
    [['Two small packs test your first firing lanes.','两小批怪检验开局射界。'],['Fast fliers follow the first pack.','快飞怪跟随第一批入场。'],['Heavy ghosts screen a rush of fliers.','重怪掩护快飞怪突袭。']],
    [['The second wave mixes in a flier.','第 2 波夹杂飞怪。'],['Fliers probe the line; heavies and an elite follow.','飞怪探线，随后是重怪与精英。'],['W6 seals plots 3·4 and 5·6. Stop the Boss in W7.','第 6 波封住 3·4 与 5·6 塔位，第 7 波须拦住首领。']],
    [['Resolve at least five waves and survive 120 battle seconds.','存活至有效战斗 120 秒，且至少处理完 5 波。'],['Fliers pull ahead of the heavy rear guard.','飞怪在前，重怪殿后。'],['Tighter, faster packs. Resolve Wave 5 before time runs out.','批次更密、移动更快；截止前须处理完第 5 波。']]
  ];
  const cards = [
    [[['Field · Raised plot','阵地 · 临时高台'],['Mark a non-high plot: its tower gains +0.5 range.','指定一个非高台塔位，驻塔射程 +0.5。']],
     [['Trade · Opening order','营业 · 开门订单'],['Deliver one T2 for 18 instead of 12.','交一座 T2，得 18 币而非 12。']],
     [['Rite · First gift','仪式 · 祭桌首礼'],['Your first offering grants 75 charge instead of 50.','首份供品充能 75，而非 50。']]],
    [[['Field · Crossfire','阵地 · 转角协防'],['Mark T7 for +0.25 blast radius. No T7? Mark a tower for +0.25 range.','标记 T7，爆圈半径 +0.25。没有 T7 则标记任一塔，射程 +0.25。']],
     [['Trade · Selective stock','营业 · 定向进货'],['The first purchase can take the second piece for 12.','本段首笔可花 12 币买候补棋。']],
     [['Rite · Emergency gift','仪式 · 应急献礼'],['The first offering heals one extra HP, up to 10.','首份供品额外回 1 血，上限 10。']]],
    [[['Field · Last stand','阵地 · 守门楔子'],['Mark T1, T3, T4, T7 or T8: +25% eligible direct damage in the final three tiles.','标记 T1、T3、T4、T7 或 T8：终点前三格内的指定直伤 +25%。']],
     [['Trade · Rush order','营业 · 加急补给'],['Buy up to three pieces this phase, still 12 each.','本段最多买三枚，每枚仍为 12 币。']],
     [['Rite · Lingering shock','仪式 · 延长冲击'],['Shock slows for 4.5 seconds instead of 3.','冲击减速持续 4.5 秒，而非 3 秒。']]]
  ];
  let lang = 0, level, run, selected, pending, note, field, actionKey, last = null, carry = 0;
  const t = key => (copy[key] || [key,key])[lang];
  const put = (id, text) => { const el = byId(id); if (el.textContent !== text) el.textContent = text; };
  const button = (text, fn, disabled=false) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.disabled = disabled; b.onclick = fn;
    return b;
  };
  const tileName = cell => `${TD.row(cell,run.map)+1}·${TD.col(cell,run.map)+1}`;
  const running = () => !!run.card && ['prep','battle'].includes(run.state);
  function chooseCell(cell){
    if (!run.available(cell)) return;
    note = '';
    if (pending){
      const {type,source} = pending;
      if (type === 'mark' && run.mark(cell)) pending = null;
      else if (type === 'craft'){
        if (run.canCraft(source,cell)) pending = {type:'confirmGift',source,cell};
        else note = 'pair';
      } else if (['free','buy','second'].includes(type)){
        if (run.place(cell,type)) pending = null;
        else note = 'blocked';
      }
    } else if (selected != null && selected !== cell && (run.merge(selected,cell) || run.move(selected,cell))) {
      note = '';
    }
    selected = cell;
    byId('plot-list').value = String(cell);
    sync();
  }
  function reset(i){
    run?.combat.clear();
    level = i; run = Trial.create(i); selected = null; pending = null; note = '';
    carry = 0;
    gestures?.reset();
    field?.clear();
    const list = byId('plot-list');
    list.replaceChildren(new Option(t('pick'),''));
    const layer = byId('plots');
    layer.replaceChildren();
    for (const cell of run.map.build){
      const b = button('',() => chooseCell(cell));
      b.className = 'plot'; b.tabIndex = -1; b.dataset.cell = cell;
      layer.append(b);
      list.add(new Option(tileName(cell),String(cell)));
    }
    if (scene) field = landscape(run.map);
    actionKey = '';
    sync();
  }
  function sync(){
    const wave = run.state === 'prep' ? run.cleared+1 : run.wave;
    const end = ['won','lost'].includes(run.state);
    const time = Math.ceil(run.spec.deadline ? (run.spec.deadline-run.time)/1000 : run.time/1000);
    put('vitals',`${t('hp')} ${run.hp}/10`);
    put('wave',`${t('phase')} ${run.phase+1} · ${t('wave')} ${wave}/${run.spec.waves.length}`);
    put('clock',`${Math.floor(time/60)}:${String(time%60).padStart(2,'0')}`);
    put('money',`${t('workshop')} ${run.coins}`);
    put('target-status',run.targetIds.size ? `${run.targetIds.size} ${t(run.targetIds.size === 1 ? 'targetOne' : 'targetCount')}` : '');
    byId('boss').hidden = run.bossHp == null || run.bossHp === 0;
    if (!byId('boss').hidden) {
      const bar=byId('boss-hp');
      if(bar.max!==run.bossMaxHp)bar.max=run.bossMaxHp;
      bar.value = run.bossHp;
      put('boss-text',`${t('boss')} · ${Math.ceil(run.bossHp)}/${run.bossMaxHp}`);
    }
    const key = JSON.stringify([level,lang,run.phase,run.state,run.card,run.hp,run.free,run.coins,run.paid,run.queue,
      run.orders,run.energy,run.gift,run.enemies.some(run.combat.enemy),[...run.board].map(([c,p])=>[c,p.tier]),
      selected,pending,note,wave,run.ledger.length]);
    if (key === actionKey) return;
    actionKey = key;
    byId('field').toggleAttribute('data-plot-action',!!pending);
    document.querySelectorAll('[data-text]').forEach(el => { el.textContent = t(el.dataset.text); });
    document.querySelectorAll('[data-label]').forEach(el => {
      el.setAttribute('aria-label',t(el.dataset.label));
      if (el.tagName==='BUTTON') el.title=t(el.dataset.label);
    });
    byId('language').setAttribute('aria-label',t('chooseLanguage'));
    const tabs = byId('levels');
    if (tabs.dataset.lang !== String(lang) || tabs.dataset.level !== String(level)){
      tabs.dataset.lang = lang; tabs.dataset.level = level;
      tabs.replaceChildren(...names.map((name,i)=>{
        const b = button(name[lang],()=>{ if (i !== level) reset(i); });
        b.setAttribute('aria-pressed', i === level);
        return b;
      }));
    }
    const valid = running();
    const tile = run.available(selected) ? run.board.get(selected) : null;
    const titles = byId('plot-list');
    titles.options[0].text = t('pick');
    run.map.build.forEach((cell,i)=>{
      const p = run.board.get(cell), b = byId('plots').children[i];
      const name = `${tileName(cell)} · ${p ? 'T'+p.tier : t('empty')}${!run.available(cell) ? ' · '+t('sealed') : run.map.high.includes(cell) ? ' · '+t('high') : ''}`;
      titles.options[i+1].text = name; titles.options[i+1].disabled = !run.available(cell);
      b.title = name; b.disabled = !run.available(cell) || end;
      b.toggleAttribute('data-selected',cell === selected || pending?.type === 'mark' && run.canMark(cell));
      b.toggleAttribute('data-marked',run.marked(cell));
    });
    const primary = byId('primary'), shock = byId('shock');
    primary.textContent = t(run.state === 'prep' ? 'start' : run.state === 'paused' ? 'resume' : 'pause');
    primary.disabled = run.state === 'prep' && (!run.card || run.needsMark());
    shock.textContent = `${t('shock')} ${run.energy}%`;
    shock.disabled = run.state !== 'battle' || run.energy !== 100 || !run.enemies.some(run.combat.enemy);
    const options = byId('cards');
    const cardState = `${lang}.${level}.${run.phase}.${run.card}`;
    if (options.dataset.state !== cardState){
      options.dataset.state = cardState;
      options.replaceChildren(...cards[run.phase].map(([label,desc],i)=>{
        const track = Trial.tracks[i];
        if (run.card && run.card !== track) return null;
        const b = button('',()=>{ if (run.choose(track)){
          pending = track === 'defense' && run.map.build.some(run.canMark) ? {type:'mark'} : null;
          sync(); byId(pending ? 'plot-list' : 'primary').focus();
        }});
        const strong = document.createElement('strong'), span = document.createElement('span');
        strong.textContent = label[lang]; span.textContent = desc[lang]; b.append(strong,span);
        b.disabled = !!run.card;
        return b;
      }).filter(Boolean));
    }
    put('threat',!run.card ? `${t('choose')} · ${threats[level][run.phase][lang]}` : threats[level][run.phase][lang]);
    const result=byId('trial-result'), showResult=end&&result.hidden;
    result.hidden=!end;
    byId('trial-controls').hidden=end;
    if (end){
      put('trial-result-title',t(run.state));
      put('trial-result-reason',run.state==='lost' ? t(run.reason==='boss' ? 'bossLoss' : run.reason) : '');
      put('trial-summary',`${t('cleared')} ${run.cleared} · ${t('kills')} ${run.kills} · ${t('leaks')} ${run.leaks}`);
      byId('trial-next').hidden=run.state!=='won'||level===names.length-1;
      if (showResult && !display.blocked()){
        result.parentElement.scrollTop=0;
        byId('trial-result-title').focus();
      }
    }
    const list = byId('action-list'), focused = document.activeElement?.dataset.action;
    list.replaceChildren();
    const add = (id,label,fn,disabled=false) => {
      const b = button(label,()=>{ fn(); sync(); },disabled);
      b.dataset.action = id; list.append(b);
    };
    const queue = run.queue.slice(0,3).map(n=>'T'+n).join(' / ') || '0';
    if (!end && run.card){
      const start = type => {
        if (run.open(selected) && run.place(selected,type)) pending = null;
        else pending = {type};
      };
      if (!pending || ['free','buy','second'].includes(pending.type)) {
        const packed = !run.map.build.some(run.open);
        add('free',`${t('free')} ${run.free}`,()=>start('free'),!valid || !run.free || !run.queue.length || packed);
        add('buy',`${t('buy')} T${run.queue[0] || '–'} · ${Trial.price} (${run.cap-run.paid})`,()=>start('buy'),
          !valid || !run.queue.length || run.paid >= run.cap || run.coins < Trial.price || packed);
        if (run.swapBuy()) add('second',`${t('second')} T${run.queue[1]} · ${Trial.price}`,()=>start('second'),!valid || run.coins < Trial.price || packed);
      }
      if (!pending){
        run.orders.forEach((o,i)=>add(`order${i}`,`T${o.tier} · ${o.done ? t('filled') : '+'+o.coins+' '+t('order')}`,
          ()=>{
            if (run.order(i,selected)) field?.pickup('coin',selected);
            selected=null; titles.value='';
          },!valid || tile?.tier !== o.tier || o.done));
        if (run.canRecycle(selected)) add('recycle',t('recycle'),()=>{pending={type:'recycle',source:selected};});
        if (run.map.build.some(cell=>run.canCraft(selected,cell))) add('craft',t('craft'),()=>{pending={type:'craft',source:selected};});
        if (run.gift){
          const gain = run.giftYield();
          add('offer',`${t('offer')} T${run.gift} · +${gain.hp} ${t('hp')}, +${gain.energy}%`,()=>{
            if (run.deliver()) field?.pickup('offer',run.map.path.at(-1));
          },!valid || !gain.hp && !gain.energy);
        }
      } else if (pending.type !== 'mark'){
        if (['confirmGift','recycle'].includes(pending.type)) add('confirm',t('confirm'),()=>{
          if (pending.type === 'confirmGift') run.craft(pending.source,pending.cell);
          else run.recycle(pending.source);
          pending=null; selected=null; titles.value='';
        });
        add('cancel',t('cancel'),()=>{pending=null;});
      }
    }
    if (focused) list.querySelector(`[data-action="${focused}"]:not(:disabled)`)?.focus({preventScroll:true});
    const hint = {mark:'mark',craft:'pair',confirmGift:'craft',recycle:'recycle',free:'pick',buy:'pick',second:'pick'};
    put('selection',end || !run.card ? '' : `${t('supply')}: ${queue}${tile ? ` · T${tile.tier} / ${run.range(selected).toFixed(2)}` : ''}`);
    const emptyGate = run.state==='prep' && run.phase===2 && run.card==='defense' && !run.map.build.some(run.canMark);
    put('notice', note ? t(note) : pending ? t(hint[pending.type]) : emptyGate ? t('wasted') :
      tile ? attack[tile.tier-1][lang] : '');
    byId('ledger-items').replaceChildren(...run.ledger.map(e=>{
      const li=document.createElement('li'); li.textContent=`${t('phase')} ${e.phase} · ${t(e.kind)} ${e.delta > 0 ? '+' : ''}${e.delta}`; return li;
    }));
  }
  function startTrialFromResult(i){
    reset(i);
    byId('cards').querySelector('button').focus({preventScroll:true});
  }
  byId('trial-replay').onclick=()=>startTrialFromResult(level);
  byId('trial-next').onclick=()=>startTrialFromResult(level+1);
  byId('primary').onclick = ()=>{
    if (run.state === 'prep') run.begin(); else run.pause();
    pending = null; note = ''; carry = 0; sync();
  };
  byId('shock').onclick = ()=>{run.shock(); sync();};
  byId('plot-list').onchange = e => { if (e.target.value !== '') chooseCell(Number(e.target.value)); };
  byId('language').onclick = e=>{
    lang ^= 1; document.documentElement.lang = lang ? 'zh-CN' : 'en';
    e.currentTarget.textContent = lang ? 'EN' : '中文'; e.currentTarget.lang = lang ? 'en' : 'zh-CN'; sync();
  };
  document.addEventListener('visibilitychange',()=>{
    last = null; carry = 0;
    if (document.hidden) gestures?.cancel();
    if (document.hidden && run.state === 'battle') {run.pause(); pending=null; sync();}
  });

  const bounds = byId('field');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let renderer, scene, camera, gestures, audio;
  function activate(){
    display.activate();
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio && !audio) audio = new Audio();
    if (audio?.state==='suspended') audio.resume().catch(()=>{});
  }
  const display = TrialDisplay.create(byId('fullscreen'),byId('rotate-screen'),()=>{
    last = null; carry = 0; gestures?.cancel();
  });
  byId('primary').addEventListener('click',activate);
  bounds.addEventListener('click',e=>{
    activate();
    if (e.target === bounds || e.target.id === 'battle') run.selectTargets([]);
  });
  document.addEventListener('keydown',e=>{
    if (e.key === 'Escape' && !display.blocked()) run.selectTargets([]);
  });
  if (byId('battle').getContext('webgl2', {antialias:true,alpha:false}) ||
      byId('battle').getContext('webgl', {antialias:true,alpha:false})){
    renderer = new THREE.WebGLRenderer({canvas:byId('battle'),antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x263237);
    scene.fog = new THREE.FogExp2(0x263237,.025);
    camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,90);
    const controls=byId('view-controls');
    controls.hidden=false;
    bounds.setAttribute('data-camera','');
    controls.querySelectorAll('[data-icon]').forEach(button=>{
      button.firstElementChild.src=PixelArt.icon(button.dataset.icon);
    });
    gestures=TrialCamera.gestures(bounds,controls,{
      zoom:factor=>field?.view.zoom(factor),
      pan:(dx,dy)=>field?.view.pan(dx,dy),
      orbit:(dx,dy)=>field?.view.orbit(dx,dy),
      reset:()=>field?.view.reset()
    },(x1,y1,x2,y2)=>field?.selectBox(x1,y1,x2,y2));
    const light = new THREE.DirectionalLight(0xffd9b3,2.05);
    light.position.set(-5,9,6);
    BattleScenery.sunShadows(light);
    scene.add(light,new THREE.HemisphereLight(0xc7e9ff,0x7e6451,1.20));
    BattleScenery.atlasReady.catch(()=>{});
  } else {
    byId('battle').hidden = true;
    bounds.insertAdjacentText('beforeend',t('webgl'));
  }
  function landscape(map){
    const group = new THREE.Group(), actors = new Map(), towers = new Map(), mats = new Map();
    const traffic=TD.actorTraffic();
    let trafficAt=0;
    const targetLayer = byId('targets'), targetButtons = new Map(), sites = new Map();
    const owned = [];
    const point = cell => new THREE.Vector3(TD.col(cell,map)-(map.width-1)/2,0,TD.row(cell,map)-(map.height-1)/2);
    const cx = (map.width-1)/2, cz = (map.height-1)/2;
    const xy = e => new THREE.Vector3(e.c-cx,0,e.r-cz);
    const entry = point(map.path[0]), dir = entry.clone().sub(point(map.path[1]));
    const house = entry.clone().addScaledVector(dir,1.12+map.leadIn), end = point(map.path.at(-1));
    const scenery = BattleScenery.build(map,house,point);
    group.add(scenery); scene.add(group);
    for (const site of run.worldTargets.filter(e=>e.type==='site')){
      const model = BattleScenery.destructible(map,site.kind);
      model.position.copy(xy(site)); group.add(model); sites.set(site,model);
    }
    const stone = new THREE.CylinderGeometry(.42,.5,.12,8);
    owned.push(stone);
    const matte = color => {
      if (!mats.has(color)){
        const mat = new THREE.MeshStandardMaterial({color,roughness:1}); mats.set(color,mat); owned.push(mat);
      }
      return mats.get(color);
    };
    const road = map.path.map(point);
    const pads = new Map();
    map.build.forEach(cell=>{
      const pad=new THREE.Mesh(stone,matte(map.high.includes(cell)?0x87977d:0x567970));
      pad.position.copy(point(cell)); if (map.high.includes(cell)) pad.position.y = .1;
      pad.receiveShadow=true;
      group.add(pad); pads.set(cell,pad);
    });
    const effects = TrialEffects.create(group,xy,camera,shot=>{
      const model=towers.get(shot.cell);
      return model?.userData.id===shot.source.id ? model.children[0] : null;
    });
    const hostMarker = document.createElement('span');
    hostMarker.className='host-marker';hostMarker.hidden=true;
    const icon=document.createElement('img'), countdown=document.createElement('b');
    icon.src='vendor/assets/spooky-bits/Spooky-Bits-16x16/singles/2x/creatures/bat.png';
    icon.alt='';hostMarker.append(icon,countdown);targetLayer.append(hostMarker);
    const keeper=BattleScenery.character('ghost');
    keeper.position.copy(end); keeper.scale.setScalar(.93); group.add(keeper);
    keeper.traverse(node=>{if(node.isMesh)node.castShadow=true;});
    const keeperGround=BattleScenery.groundAt(scenery,end.x,end.z);
    keeper.position.y+=keeperGround-new THREE.Box3().setFromObject(keeper,true).min.y;
    BattleScenery.placeShadow(BattleScenery.contactShadow(keeper),keeperGround-keeper.position.y,.30,0,.93);
    const v = new THREE.Vector3();
    const hits = [...byId('plots').children].map(b=>{
      const cell=Number(b.dataset.cell), pos=point(cell);
      if (map.high.includes(cell)) pos.y=.1;
      return [b,pos];
    });
    const view = TrialCamera.create(camera,house.clone().add(end).multiplyScalar(.30),
      [...map.build.map(point),...road,...TD.residentRoutes(map).map(xy),house,end],map,(half,height)=>{
      const size=Math.min(42,Math.max(16,height/half*.265));
      for (const [b,pos] of hits){
        v.copy(pos).project(camera);
        b.style.left=`${50+v.x*50}%`; b.style.top=`${50-v.y*50}%`;
        b.style.visibility=Math.abs(v.x)>1 || Math.abs(v.y)>1 ? 'hidden' : '';
        b.style.width=`${size}px`; b.style.height=`${size}px`;
      }
    });
    function resize(){
      const w=bounds.clientWidth,h=bounds.clientHeight;
      if(!w || !h)return;
      gestures.cancel();
      renderer.setSize(w,h,false);
      view.resize(w,h);
    }
    const observer=new ResizeObserver(resize); observer.observe(bounds); resize();
    return {
      view,
      pickup(kind,cell){effects.pickup(kind,{r:TD.row(cell,map),c:TD.col(cell,map)});},
      selectBox(x1,y1,x2,y2){
        run.selectTargets([...targetButtons].filter(([,b])=>{
          if (b.hidden || b.disabled) return false;
          const rect = b.getBoundingClientRect(), x=rect.left+rect.width/2, y=rect.top+rect.height/2;
          return x>=Math.min(x1,x2) && x<=Math.max(x1,x2) && y>=Math.min(y1,y2) && y<=Math.max(y1,y2);
        }).map(([id])=>id));
      },
      clear(){
        observer.disconnect(); targetLayer.replaceChildren();
        effects.clear();
        BattleScenery.dispose(scenery);
        for (const model of sites.values()) BattleScenery.dispose(model);
        scene.remove(group); owned.forEach(asset=>asset.dispose());
      },
      draw(now,alpha){
        const seconds=run.time/1000, motion=!reduce.matches, battling=run.state==='battle';
        const possession=run.combat.possession;
        const airborne=new Set(run.combat.effects.filter(s=>s.kind==='head').map(s=>s.source));
        const wind=TrialEffects.windHeadings(run.combat,run.time);
        for (const [cell,model] of towers) if (run.board.get(cell)?.id !== model.userData.id ||
            run.board.get(cell)?.tier !== model.userData.tier) {group.remove(model); towers.delete(cell);}
        for (const [cell,p] of run.board){
          let model=towers.get(cell);
          if (!model){
            model=new THREE.Group(); model.add(ShopVisuals.item(p.tier)); group.add(model); towers.set(cell,model);
            model.userData={id:p.id,tier:p.tier,shadow:BattleScenery.contactShadow(model)};
            model.position.copy(point(cell)); model.position.y=map.high.includes(cell) ? .17 : .08;
            model.scale.setScalar(.83);
            BattleScenery.placeShadow(model.userData.shadow,pads.get(cell).position.y+.06-model.position.y,.32,0,.83);
          }
          const rig=model.children[0];
          ShopVisuals.strike(rig,p.lastFire/1000);
          ShopVisuals.pose(rig,p.tier,run.state === 'prep' ? now+cell*.08 : seconds+cell*.08,seconds,motion);
          if (p.tier===7) rig.userData.parts.skull.visible=!airborne.has(p);
          model.rotation.y = wind.get(p)??(['battle','paused'].includes(run.state) && p.aim && p.aim.hp > 0
            ? Math.atan2(p.aim.c-TD.col(cell,map),p.aim.r-TD.row(cell,map)) : 0);
          BattleScenery.seatTower(rig,pads.get(cell).position.y+.06);
          model.visible=run.available(cell);
        }
        for (const [cell,pad] of pads) pad.material=matte(!run.available(cell)?0x533c69:run.marked(cell)?0x65a98f:map.high.includes(cell)?0x889879:0x567970);
        const moving=[...run.enemies].sort((a,b)=>a.id-b.id)
          .concat(run.worldTargets.filter(e=>e.type==='resident' && e.hp));
        const active=new Set(moving.map(e=>e.id));
        for (const [id,actor] of actors) if (!active.has(id)) {group.remove(actor.rig.model); actors.delete(id);}
        const clock=Math.max(0,run.time-(battling ? (1-alpha)*Trial.step : 0));
        const poseTime=run.state==='prep' ? now : clock/1000;
        const bodies=moving.map(e=>{
          let a=actors.get(e.id);
          if (!a){
            const rig=e.kind==='raven'?ClassicArt.actor(e.kind):TrialActors.create(e.kind);
            if(rig.size)rig.height=rig.size.top;
            if(e.type==='resident'){
              BattleScenery.tintResident(rig.body);
              rig.model.add(BattleScenery.residentBadge((rig.height+.19)/rig.model.scale.y));
            }
            const next=e.type ? e.next||e.at.neighbors[0] : TD.routePoint(map,e.progress+.08);
            const heading=Math.atan2(next.c-e.c,next.r-e.r);
            a={rig,r:e.r,c:e.c,fromR:e.r,fromC:e.c,
              heading,angle:heading,distance:0,sample:run.time};
            group.add(rig.model); actors.set(e.id,a);
          }
          if (a.sample!==run.time){
            a.fromR=a.r; a.fromC=a.c;
            a.r=e.r; a.c=e.c; a.sample=run.time;
            const dr=a.r-a.fromR, dc=a.c-a.fromC;
            if(e.type && Math.hypot(dr,dc)>.0001)a.heading=Math.atan2(dc,dr);
          }
          const held=possession?.host===e && possession.start!=null;
          if(!e.type){
            const next=TD.routePoint(map,e.progress+(held?-.08:.08));
            a.heading=Math.atan2(next.c-e.c,next.r-e.r);
          }
          const mix=battling ? alpha : 1;
          if(!e.type){
            const from=e.previousProgress??e.progress;
            const progress=Math.abs(e.progress-from)>.25?e.progress:THREE.MathUtils.lerp(from,e.progress,mix);
            return TD.routePoint(map,progress);
          }
          return {id:e.id,r:THREE.MathUtils.lerp(a.fromR,a.r,mix),c:THREE.MathUtils.lerp(a.fromC,a.c,mix),
            heading:a.heading,radius:TD.raidRadius(e),
            canStand:(r,c)=>TD.residentCanStand(map,r,c)};
        });
        const standing=traffic(bodies.filter((_,i)=>moving[i].type),(clock-trafficAt)/1000);
        moving.forEach((e,i)=>{if(!e.type)standing.set(e.id,bodies[i]);});
        trafficAt=clock;
        for(const e of moving){
          const a=actors.get(e.id), spot=standing.get(e.id);
          a.rig.model.visible=!!spot;
          if(!spot)continue;
          const prev=a.spot||spot, dc=spot.c-prev.c, dr=spot.r-prev.r,stride=Math.hypot(dr,dc);
          a.spot=spot;
          if(stride>.0001){
            a.angle=Math.atan2(dc,dr);a.distance+=stride;a.movedAt=clock;
          }
          const x=spot.c-cx,z=spot.r-cz;
          const pad=e.type==='resident'?pads.get(TD.index(Math.round(spot.r),Math.round(spot.c),map)):null;
          const ground=BattleScenery.groundAt(scenery,x,z,pad);
          a.rig.model.position.set(x,ground,z);
          const held=possession?.host===e && possession.start!=null;
          a.rig.model.rotation.y=held ? a.heading : a.angle;
          const bite=held ? TrialActors.biteMotion(possession.biteAt,run.time) : 0;
          const poseActor=a.rig.frames?ClassicArt.poseActor:TrialActors.pose;
          poseActor(a.rig,a.distance,poseTime+e.id*.27,battling&&clock-(a.movedAt??-100)<90,motion,bite);
          TrialActors.ground(a.rig,a.rig.model,ground);
        }
        for (const [site,model] of sites) model.visible = !!site.hp;
        const selectable = run.targets(), targetableIds = new Set(selectable.map(e=>e.id));
        const candidates = [...selectable,...run.enemies.filter(e=>e.hp>0&&!targetableIds.has(e.id))]
          .filter(e=>e.type==='site'||standing.has(e.id));
        const ids = new Set(candidates.map(e=>e.id));
        for (const [id,b] of targetButtons) if (!ids.has(id)){
          if (b === document.activeElement) byId('target-box').focus({preventScroll:true});
          b.remove(); targetButtons.delete(id);
        }
        const pixels = bounds.clientHeight*camera.zoom/camera.top;
        for (const e of candidates){
          let b = targetButtons.get(e.id);
          if (!b){
            b = button('',()=>run.selectTargets([e.id]));
            b.className = 'battle-target';
            b.dataset.kind = e.kind; b.dataset.type = e.type || 'enemy';
            b.innerHTML='<span class="target-vitals" aria-hidden="true"><span class="target-hp-value" hidden></span><progress></progress></span><span class="target-name" aria-hidden="true" hidden></span>';
            targetButtons.set(e.id,b); targetLayer.append(b);
          }
          const canSelect=targetableIds.has(e.id);
          if(!canSelect && b===document.activeElement)byId('target-box').focus({preventScroll:true});
          b.disabled=!canSelect;
          const status=possession?.host===e && possession.start!=null ? 'possessed' : e.possessed ? 'wasHost' : '';
          b.dataset.status=status;
          const label = `${t(e.kind)} · ${Math.ceil(e.hp)}/${e.maxHp} ${t('hp')}${status ? ' · '+t(status) : ''}`;
          if (b.title !== label){
            b.title = label; b.setAttribute('aria-label',label);
          }
          const selected=run.targetIds.has(e.id), pressed=String(selected);
          if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed',pressed);
          const vitals=b.firstElementChild, value=vitals.firstElementChild, bar=vitals.lastElementChild, name=b.lastElementChild;
          vitals.hidden=e.kind==='boss'||!!e.type&&!selected&&!(run.time-e.lastHit<1800);
          value.hidden=!selected;
          name.hidden=!selected;
          if(selected){
            const hp=`${Math.ceil(e.hp)} / ${e.maxHp}`;
            if(value.textContent!==hp)value.textContent=hp;
            if(name.textContent!==t(e.kind))name.textContent=t(e.kind);
          }
          if(bar.max!==e.maxHp)bar.max=e.maxHp;
          if(bar.value!==e.hp)bar.value=e.hp;
          const rig=actors.get(e.id)?.rig;
          if (rig){
            v.copy(rig.model.position); v.y+=rig.height+rig.body.position.y*.5+(e.type==='resident'?.29:0);
          } else {
            v.set(e.c-cx,e.kind==='cabin'?.33:e.kind==='lamppost'?.24:.12,e.r-cz);
          }
          v.project(camera);
          b.hidden = Math.abs(v.x)>1 || Math.abs(v.y)>1;
          const size = THREE.MathUtils.clamp(pixels*(e.type==='site'?.40:.35),14,32);
          b.style.width = `${size}px`; b.style.height = `${size}px`;
          b.style.left = `${50+v.x*50}%`; b.style.top = `${50-v.y*50}%`;
        }
        hostMarker.hidden=!possession||!standing.has(possession.host.id);
        if (!hostMarker.hidden){
          const rig=actors.get(possession.host.id)?.rig;
          v.copy(rig?.model.position || xy(possession.host));v.y+=(rig?.height || .5)+.46;v.project(camera);
          hostMarker.hidden=Math.abs(v.x)>.96 || Math.abs(v.y)>.94;
          hostMarker.style.left=`${50+v.x*50}%`;hostMarker.style.top=`${50-v.y*50}%`;
          const remaining=possession.start==null ? '' : (Math.max(0,possession.until-run.time)/1000).toFixed(1);
          const value=remaining ? `${remaining}s` : '…';
          if(countdown.textContent!==value) countdown.textContent=value;
          hostMarker.style.setProperty('--remaining',remaining ? `${Number(remaining)*20}%` : '100%');
          hostMarker.toggleAttribute('data-strike',TrialActors.biteMotion(possession.biteAt,run.time)>0);
          hostMarker.title=t(remaining ? 'possessed' : 'reserving');
        }
        effects.draw(run,selected,motion,alpha,now*1000);
        renderer.render(scene,camera);
      }
    };
  }
  if(renderer)await ClassicArt.prepareRaven();
  reset(0);
  function frame(now){
    if (last != null && !document.hidden && !display.blocked() && run.state === 'battle'){
      carry += Math.min(250,now-last);
      while(carry>=Trial.step && run.state === 'battle'){
        carry-=Trial.step;run.tick();
        for(const shot of run.combat.visuals) if(shot.start===run.time) TowerAudio.hit(audio,shot.tier);
        for(const shot of run.shots) if([1,3,4,7].includes(shot.tier) || shot.kind==='world') TowerAudio.hit(audio,shot.tier);
      }
      if(run.state!=='battle'){carry=0;pending=null;selected=null;byId('plot-list').value='';}
    }
    last=now;
    if (!document.hidden && !display.blocked()) {sync(); field?.draw(now/1000,carry/Trial.step);}
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})(HauntedDefense, HauntedTrial);
