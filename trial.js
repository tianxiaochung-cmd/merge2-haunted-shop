var HauntedTrial = (function(TD){
  const step = 50, price = 12, openingGrant = 24, phaseGrant = 12;
  const bounty = {imp:5,flying:8,heavy:10,elite:20,boss:200};
  const tracks = ['defense', 'business', 'ritual'];
  const supply = [2,1,2,3,1,2,2,1,3,2,1,2,2,3,1];
  // Each string is a spawn batch: imp, heavy, flying, elite, Boss.
  const kinds = {i:'imp',h:'heavy',f:'flying',e:'elite',b:'boss'};
  const stages = [
    {map:1, ends:[1,2,3], starters:[15,24,25], waves:[['ii','ii'],['ii','ffi'],['hhhi','ffif','fffi']]},
    {map:9, ends:[2,5,7], starters:[16,23,19], seals:[19,37],
      waves:[['iii','ii'],['iii','ifi'],['ff','fff'],['hii','hhi'],['hhi','eii','hi'],['hhf','eff','hfi'],['bii','hfi','ffi']]},
    {map:6, ends:[2,4,6], starters:[3,7,26], deadline:120000, minimum:5,
      waves:[['iii','ii'],['ii','iii'],['fff','ffi'],['fff','hhii'],['hhf','hffi','fff'],['ehf','hffi']]}
  ];
  function create(level,combatProfile){
    const spec = stages[level], map = TD.maps[spec.map], end = map.path.length - 1;
    const s = {spec,map,time:0,phase:-1,wave:0,cleared:0,state:'prep',hp:10,energy:0,coins:0,
      queue:supply.slice(),board:new Map(),ledger:[],enemies:[],shots:[],kills:0,leaks:0,phases:[]};
    let id = 0, nextWave = 0, pending = [], waveStart = 0;
    let firstGift, crafted, recycled, usedShock = false, mark;
    const targetIds = new Set();
    const paths = TD.residentRoutes(map), starts = TD.residentStarts(paths,map);
    const worldTargets = [
      ...map.structures.map(site => ({...site,type:'site',r:TD.row(site.cell,map),c:TD.col(site.cell,map)})),
      ...TD.residentPlan(map,[['cat','specter'],['scarecrow','skeleton'],['zombie','specter']][level]).map((spec,i) => {
        const npc={...spec,type:'resident',slot:i,start:starts[i],life:0};
        TD.spawnResident(npc,npc.start);
        return npc;
      })
    ].map(e => ({...e,id:++id,maxHp:e.hp}));
    const tower = tier => ({tier,id:++id,ready:s.time,aim:null,lastFire:-Infinity});
    spec.starters.forEach((cell,i) => s.board.set(cell,tower(i === 2 ? 2 : 1)));
    const credit = (kind, delta) => { s.coins += delta; s.ledger.push({kind,delta,phase:s.phase+1,time:s.time}); };
    const paidResidents = new Set();
    function damage(target,amount,tier){
      target.hp -= amount;
      if (target.type && amount > 0) target.lastHit = s.time;
      if (target.hp || s.state !== 'battle' || tier === 0) return;
      if (!target.type && bounty[target.kind]) credit('raidBounty',bounty[target.kind]);
      if (target.type === 'resident' && !paidResidents.has(target.slot)){
        paidResidents.add(target.slot);
        credit('residentBounty',target.coins);
      }
    }
    function prepare(){
      s.phase++;
      s.state = 'prep';
      s.card = null;
      targetIds.clear();
      mark = null;
      s.paid = 0;
      s.cap = s.phase ? 2 : openingGrant / price;
      firstGift = crafted = recycled = false;
      s.orders = (s.phase ? [[2,12],[3,18]] : [[1,6],[2,12]])
        .map(([tier,coins]) => ({tier,coins,done:false}));
      s.phases.push({time:s.time,wave:s.cleared+1,hp:s.hp,coins:s.coins});
      credit(s.phase ? 'base' : 'opening',s.phase ? phaseGrant : openingGrant);
      if (s.phase && s.cleared > spec.ends[s.phase-1]-1) credit('waves',4);
    }
    const sealed = cell => spec.seals?.includes(cell) && s.wave === 6;
    const available = cell => map.buildSet.has(cell) && !sealed(cell);
    const active = cell => available(cell) ? s.board.get(cell) : undefined;
    Object.assign(s,{targetIds,worldTargets});
    const door=-map.leadIn-.98;
    const combat = TrialCombat.create(s,active,{...combatProfile,queue:true,damage,
      entrySpeed:e=>e.progress<0?e.speed*(-door/map.leadIn):null});
    const open = cell => available(cell) && !s.board.has(cell);
    const actions = () => s.card && (s.state === 'prep' || s.state === 'battle');
    const swapBuy = () => s.phase === 1 && s.card === 'business' && s.paid === 0 && s.queue.length > 1;
    function canMark(cell){
      if (s.card !== 'defense' || !available(cell)) return false;
      if (s.phase === 0) return !map.high.includes(cell);
      const p = active(cell);
      return !!p && (s.phase === 2 ? TrialCombat.gateTiers.includes(p.tier) :
        p.tier === 7 || ![...s.board].some(([c,t]) => available(c) && t.tier === 7));
    }
    function boosted(cell,p){
      return !!mark && (s.phase === 0 ? cell === mark.cell : p.id === mark.id);
    }
    function range(cell){
      const p = active(cell);
      if (!p) return 0;
      const high = map.high.includes(cell) || s.phase === 0 && boosted(cell,p);
      return TrialCombat.rules[p.tier].reach+(high ? .5 : 0)+
        (s.phase === 1 && boosted(cell,p) && !mark.splash ? .25 : 0);
    }
    const perks = (cell,p) => ({
      radius:s.phase === 1 && boosted(cell,p) && mark.splash ? .25 : 0,
      gate:s.phase === 2 && boosted(cell,p)
    });
    function wave(){
      s.wave = s.cleared + 1;
      combat.clear();
      waveStart = s.time;
      nextWave = 0;
      pending = [];
      const tight = level === 2 && s.wave >= 5;
      // A short intra-batch gap keeps fast followers relevant without spawning a stack.
      spec.waves[s.wave-1].forEach((batch,b) => [...batch].forEach((letter,i) =>
        pending.push({kind:kinds[letter],at:step+b*(tight ? 2100 : 2900)+i*(tight ? 450 : 550)})));
    }
    const waveResults = [];
    const endsRun = (win,reason) => { s.state = win ? 'won' : 'lost'; s.reason = reason; combat.clear(); };
    const targets = () => [...s.enemies,...worldTargets].filter(combat.targetable);
    function tick(){
      if (s.state !== 'battle') return;
      s.time += step;
      s.shots.length = 0;
      for (const e of worldTargets) if (e.type === 'resident'){
        if (!e.hp){
          if (s.time < e.respawnAt) continue;
          const others = worldTargets.filter(n=>n!==e && n.type==='resident');
          const spec = TD.residentRebirth(e.kind,others.map(n=>n.kind));
          TD.spawnResident(e,TD.residentReturn(e,e.start,paths,others));
          Object.assign(e,spec,{id:++id,life:e.life+1,maxHp:spec.hp,lastHit:undefined,respawnAt:undefined});
        }
        TD.walkResident(e,step/1000,s.time/1000);
      }
      while (pending.length && waveStart+pending[0].at <= s.time){
        const {kind} = pending[0], e = TD.enemy(kind, s.wave, 1, map);
        if(!TD.raidEntryOpen(s.enemies,e,door))break;
        pending.shift();
        if (kind !== 'boss') {
          // Trial packs use fixed authored durability and cadence, not endless escalation.
          const hp = {imp:23,heavy:62,flying:29,elite:111}[kind];
          e.hp = e.maxHp = Math.round(hp*(1+.065*(s.wave-1)));
        } else {
          s.bossHp = s.bossMaxHp = e.hp;
          // A single-file boss also sets the escort pace on the final Castle wave.
          e.speed = .58;
        }
        e.progress = door;
        if (level === 2) e.speed *= s.wave >= 5 ? 1.26 : 1.16;
        Object.assign(e,TD.routePoint(map,e.progress),{id:++id});
        s.enemies.push(e);
      }
      let bossEscaped = false;
      combat.advanceStep(e => {
        e.escaped = true;
        targetIds.delete(e.id);
        s.leaks++;
        s.hp = Math.max(0,s.hp-e.damage);
        bossEscaped ||= e.kind === 'boss';
      });
      for(const e of worldTargets) if(e.type==='resident' && !e.hp && e.respawnAt==null)
        e.respawnAt=s.time+TD.residentRespawn*1000;
      s.enemies = s.enemies.filter(e => e.hp && !e.escaped).sort((a,b) => b.progress-a.progress || a.id-b.id);
      if (bossEscaped || !s.hp) return endsRun(false,bossEscaped ? 'boss' : 'health');
      const cleared = s.wave > s.cleared && !pending.length && !s.enemies.length;
      if (cleared){
        s.cleared = s.wave;
        waveResults.push({wave:s.wave,time:s.time,hp:s.hp,leaks:s.leaks});
        combat.clear();
      }
      if (spec.deadline && s.time >= spec.deadline){
        const win = s.cleared >= spec.minimum;
        return endsRun(win,win ? 'cleared' : 'deadline');
      }
      if (cleared){
        if (s.cleared === spec.waves.length){
          if (!spec.deadline) endsRun(true,'cleared');
        } else if (s.cleared === spec.ends[s.phase]) prepare();
        else nextWave = s.time+1100;
      }
      if (nextWave && s.time >= nextWave) wave();
      if (s.state === 'battle') combat.start(range,perks);
    }
    prepare();
    const needsMark = () => s.card === 'defense' && !mark && map.build.some(canMark);
    return Object.assign(s,{tick,available,open,range,swapBuy,canMark,needsMark,
      combat,targets,waveResults,
      unresolved(){return pending.length+s.enemies.length;},
      selectTargets(ids){
        if (s.state === 'won' || s.state === 'lost') return false;
        const valid = new Set(ids);
        targetIds.clear();
        for (const e of targets()) if (valid.has(e.id)) targetIds.add(e.id);
        return targetIds.size > 0;
      },
      choose(track){
        if (s.state !== 'prep' || s.card || !tracks.includes(track)) return false;
        s.card = track;
        if (track === 'business'){
          if (!s.phase) s.orders[1].coins += 6;
          if (s.phase === 2) s.cap++;
        }
        return true;
      },
      mark(cell){
        if (s.state !== 'prep' || mark || !canMark(cell)) return false;
        mark = {cell,id:active(cell)?.id,splash:active(cell)?.tier === 7};
        return true;
      },
      marked(cell){return s.card === 'defense' && boosted(cell,s.board.get(cell) || {});},
      begin(){
        if (s.state !== 'prep' || !s.card || needsMark()) return false;
        s.state = 'battle';
        wave();
        return true;
      },
      pause(){
        if (s.state === 'battle') s.state = 'paused';
        else if (s.state === 'paused') s.state = 'battle';
        else return false;
        return true;
      },
      place(cell,method='buy'){
        if (!actions() || !open(cell) || !s.queue.length || !['buy','second'].includes(method)) return false;
        if (s.paid >= s.cap || s.coins < price || (method === 'second' && !swapBuy())) return false;
        const [tier] = s.queue.splice(method === 'second' ? 1 : 0,1);
        s.board.set(cell,tower(tier));
        s.paid++;
        credit('buy',-price);
        return true;
      },
      merge(a,b){
        const p = active(a), q = active(b);
        if (!actions() || a === b || !p || p.tier !== q?.tier || p.tier === 8) return false;
        s.board.set(b,{...q,tier:q.tier+1,ready:Math.max(p.ready,q.ready),aim:null,
          skill:Math.max(p.skill || 0,q.skill || 0),retry:Math.max(p.retry || 0,q.retry || 0)});
        s.board.delete(a);
        combat.prune();
        return true;
      },
      move(a,b){
        if (!actions() || s.state !== 'prep' || !active(a) || !open(b)) return false;
        s.board.set(b,s.board.get(a)); s.board.delete(a);
        return true;
      },
      order(i,cell){
        const order = s.orders[i];
        if (!actions() || !order || order.done || active(cell)?.tier !== order.tier) return false;
        order.done = true;
        s.board.delete(cell);
        combat.prune();
        credit('order',order.coins);
        return true;
      },
      canRecycle(cell){return !!actions() && !recycled && !!active(cell);},
      recycle(cell){
        if (!s.canRecycle(cell)) return false;
        recycled = true;
        s.recycledPieces = (s.recycledPieces || 0)+1;
        s.board.delete(cell);
        combat.prune();
        return true;
      },
      canCraft(a,b){
        const tier = active(a)?.tier;
        return !!actions() && s.state === 'prep' && !crafted && !s.gift && a !== b && tier >= 2 && tier === active(b)?.tier;
      },
      craft(a,b){
        if (!s.canCraft(a,b)) return false;
        s.gift = active(a).tier;
        s.board.delete(a); s.board.delete(b);
        combat.prune();
        crafted = true;
        return true;
      },
      giftYield(){
        const ritual = s.card === 'ritual' && !firstGift;
        return {hp:Math.min(10-s.hp,(s.gift >= 5 ? 2 : 1)+(ritual && s.phase === 1 ? 1 : 0)),
          energy:Math.min(100-s.energy,50+(ritual && s.phase === 0 ? 25 : 0))};
      },
      deliver(){
        if (!actions() || !s.gift || (s.hp === 10 && s.energy === 100)) return false;
        const gain = s.giftYield();
        s.hp += gain.hp; s.energy += gain.energy;
        s.gift = null; firstGift = true;
        s.giftsDelivered = (s.giftsDelivered || 0)+1;
        return true;
      },
      shock(){
        if (s.state !== 'battle' || s.energy !== 100 || usedShock) return false;
        const targets = s.enemies.filter(combat.enemy);
        if (!targets.length) return false;
        s.energy = 0; usedShock = true;
        const duration = s.phase === 2 && s.card === 'ritual' ? 4500 : 3000;
        for (const e of targets){
          combat.hit(e,60);
          if (e.hp){
            const boss = e.kind === 'boss';
            combat.slows(e,boss ? .25 : .5,duration);
          }
        }
        const push=new Set(targets);
        TD.raidKnockback(map,s.enemies.filter(e=>e.hp),e=>push.has(e)?(e.kind==='boss'?.5:1):0,0);
        s.enemies = s.enemies.filter(e => e.hp);
        return true;
      }
    });
  }
  return {create,stages,tracks,step,price};
})(HauntedDefense);
