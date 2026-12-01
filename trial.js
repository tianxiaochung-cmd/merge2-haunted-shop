var HauntedTrial = (function(TD){
  const step = 50, price = 12;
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
  const splash = tier => tier === 2 || tier === 7;
  function create(level){
    const spec = stages[level], map = TD.maps[spec.map], end = map.path.length - 1;
    const s = {spec,map,time:0,phase:-1,wave:0,cleared:0,state:'prep',hp:10,energy:0,coins:0,free:0,
      queue:supply.slice(),board:new Map(),ledger:[],enemies:[],shots:[],kills:0,leaks:0,phases:[]};
    let id = 0, nextWave = 0, pending = [], waveStart = 0, projectiles = [];
    let firstGift, crafted, recycled, usedShock = false, mark;
    const targetIds = new Set();
    const paths = TD.residentRoutes(map).filter(p => p.neighbors.length);
    const worldTargets = [
      ...map.structures.map(site => ({...site,type:'site',r:TD.row(site.cell,map),c:TD.col(site.cell,map)})),
      ...[['skeleton','ghost'],['vampire','skeleton'],['zombie','ghost']][level].map((kind,i) => {
        const cell = spec.starters[i], r = TD.row(cell,map), c = TD.col(cell,map);
        const dist = p => (p.r-r)**2 + (p.c-c)**2;
        const from = paths.reduce((best,p) => dist(p) < dist(best) ? p : best);
        const to = from.neighbors[i%from.neighbors.length];
        return {kind,hp:kind === 'zombie' ? 36 : 24,type:'resident',r:from.r,c:from.c,from,to};
      })
    ].map(e => ({...e,id:++id,maxHp:e.hp}));
    const tower = tier => ({tier,id:++id,ready:s.time,aim:null,lastFire:-Infinity});
    spec.starters.forEach((cell,i) => s.board.set(cell,tower(i === 2 ? 2 : 1)));
    const credit = (kind, delta) => { s.coins += delta; s.ledger.push({kind,delta,phase:s.phase+1,time:s.time}); };
    function prepare(){
      s.phase++;
      s.state = 'prep';
      s.card = null;
      targetIds.clear();
      mark = null;
      s.free += 3;
      s.paid = 0;
      s.cap = s.phase ? 2 : 1;
      firstGift = crafted = recycled = false;
      s.orders = (s.phase ? [[2,12],[3,18]] : [[1,6],[2,12]])
        .map(([tier,coins]) => ({tier,coins,done:false}));
      s.phases.push({time:s.time,wave:s.cleared+1,hp:s.hp,coins:s.coins});
      credit('base',12);
      if (s.phase && s.cleared > spec.ends[s.phase-1]-1) credit('waves',4);
    }
    const sealed = cell => spec.seals?.includes(cell) && s.wave === 6;
    const available = cell => map.buildSet.has(cell) && !sealed(cell);
    const active = cell => available(cell) ? s.board.get(cell) : undefined;
    const open = cell => available(cell) && !s.board.has(cell);
    const actions = () => s.card && (s.state === 'prep' || s.state === 'battle');
    const swapBuy = () => s.phase === 1 && s.card === 'business' && s.paid === 0 && s.queue.length > 1;
    function canMark(cell){
      if (s.card !== 'defense' || !available(cell)) return false;
      if (s.phase === 0) return !map.high.includes(cell);
      const p = active(cell);
      return !!p && (s.phase === 2 || splash(p.tier) ||
        ![...s.board].some(([c,t]) => available(c) && splash(t.tier)));
    }
    function boosted(cell,p){
      return !!mark && (s.phase === 0 ? cell === mark.cell : p.id === mark.id);
    }
    function range(cell){
      const p = active(cell);
      return p ? TD.attackRange(p.tier,map,cell) +
        (boosted(cell,p) ? s.phase === 0 ? .5 : s.phase === 1 && !mark.splash ? .25 : 0 : 0) : 0;
    }
    function wave(){
      s.wave = s.cleared + 1;
      waveStart = s.time;
      nextWave = 0;
      pending = [];
      const tight = level === 2 && s.wave >= 5;
      // A short intra-batch gap keeps fast followers relevant without spawning a stack.
      spec.waves[s.wave-1].forEach((batch,b) => [...batch].forEach((letter,i) =>
        pending.push({kind:kinds[letter],at:step+b*(tight ? 2100 : 2900)+i*(tight ? 450 : 550)})));
    }
    const endsRun = (win,reason) => { s.state = win ? 'won' : 'lost'; s.reason = reason; };
    const inside = (a,b,r) => (a.r-b.r)**2 + (a.c-b.c)**2 <= r*r;
    const targetable = e => e.hp > 0 && !e.escaped && (e.type || e.progress >= 0);
    const targets = () => [...s.enemies,...worldTargets].filter(targetable);
    function hit(e,n){
      if (e.hp <= 0 || e.escaped) return;
      e.hp = Math.max(0,e.hp-n);
      if (!e.hp) targetIds.delete(e.id);
      if (e.type) return;
      if (e.kind === 'boss') s.bossHp = e.hp;
      if (!e.hp) s.kills++;
    }
    const slows = (e,amount,duration) => e.slow.push({amount,until:s.time+duration});
    function impact(shot){
      const {target:e,cell,tier,radius,gate} = shot, def = TD.towers[tier];
      if (e.type) return hit(e,def.damage);
      if (e.escaped || (e.hp <= 0 && !radius)) return;
      hit(e,def.damage * (gate && e.progress >= end-3 ? 1.25 : 1));
      if (radius) for (const other of s.enemies){
        if (other !== e && other.progress >= 0 && inside(e,other,radius)) hit(other,def.damage*(tier === 7 ? .5 : .65));
      }
      if (def.type === 'frost') slows(e,e.kind === 'boss' ? .15 : .35,1500);
      if (def.type === 'poison' && e.hp > 0) e.poison = {left:4,at:s.time+500};
      if (def.type === 'beam') for (const other of s.enemies){
        if (other === e || other.progress < 0 || !inside({r:TD.row(cell,map),c:TD.col(cell,map)},other,range(cell))) continue;
        if (inside(e,other,1.15)) hit(other,def.damage*.45);
      }
    }
    function tick(){
      if (s.state !== 'battle') return;
      s.time += step;
      s.shots.length = 0;
      for (const e of worldTargets) if (e.hp && e.type === 'resident'){
        const fraction = (1-Math.cos(s.time/1500))/2;
        e.r = e.from.r+(e.to.r-e.from.r)*fraction;
        e.c = e.from.c+(e.to.c-e.from.c)*fraction;
      }
      while (pending.length && waveStart+pending[0].at <= s.time){
        const {kind} = pending.shift(), e = TD.enemy(kind, s.wave, 1);
        if (kind !== 'boss') {
          // Trial packs use fixed authored durability and cadence, not endless escalation.
          const hp = {imp:23,heavy:62,flying:29,elite:111}[kind];
          e.hp = e.maxHp = Math.round(hp*(1+.065*(s.wave-1)));
        } else {
          s.bossHp = e.hp;
          e.speed = .47;
        }
        e.progress = -map.leadIn;
        if (level === 2) e.speed *= s.wave >= 5 ? 1.26 : 1.16;
        Object.assign(e,TD.routePoint(map,e.progress),{id:++id});
        s.enemies.push(e);
      }
      for (const e of s.enemies){
        e.slow = e.slow.filter(f => f.until > s.time);
        const field = map.slow.includes(map.path[Math.max(0,Math.floor(e.progress))]) ? .2 : 0;
        const drag = Math.max(field,...e.slow.map(f => f.amount));
        e.progress += e.speed*(1-drag)*step/1000;
        Object.assign(e,TD.routePoint(map,Math.min(end,e.progress)));
        if (e.progress >= end){
          e.escaped = true;
          targetIds.delete(e.id);
          s.leaks++;
          s.hp = Math.max(0,s.hp-e.damage);
          if (e.kind === 'boss') endsRun(false,'boss');
        } else if (e.poison?.left && e.poison.at <= s.time){
          hit(e,2.5);
          e.poison.left--;
          e.poison.at += 500;
        }
      }
      for (const shot of projectiles) if (shot.at <= s.time) impact(shot);
      projectiles = projectiles.filter(p => p.at > s.time);
      if (s.state !== 'lost' && !s.hp) endsRun(false,'health');
      s.enemies = s.enemies.filter(e => e.hp && !e.escaped).sort((a,b) => b.progress-a.progress);
      const marked = targetIds.size ? targets().filter(e => targetIds.has(e.id)) : [];
      if (s.state !== 'lost') for (const [cell,p] of s.board){
        const origin = {r:TD.row(cell,map),c:TD.col(cell,map)};
        const reach = range(cell), def = TD.towers[p.tier];
        const inReach = e => inside(origin,e,reach);
        const e = available(cell) && (marked.find(e => e.hp > 0 && inReach(e)) ||
          s.enemies.find(e => e.hp > 0 && e.progress >= 0 && inReach(e)));
        p.aim = e || null;
        if (!e || p.ready > s.time) continue;
        p.ready = s.time + Math.ceil(def.rate*1000/step)*step;
        p.lastFire = s.time;
        const shot = {cell,tier:p.tier,target:e,at:s.time+(def.type === 'beam' ? 0 : 150),
          radius:def.radius && def.radius+(s.phase === 1 && boosted(cell,p) && mark.splash ? .25 : 0),
          gate:s.phase === 2 && boosted(cell,p)};
        s.shots.push(shot);
        if (shot.at === s.time) impact(shot);
        else projectiles.push(shot);
      }
      s.enemies = s.enemies.filter(e => e.hp);
      if (s.state === 'lost') return;
      const cleared = s.wave > s.cleared && !pending.length && !s.enemies.length;
      if (cleared) { s.cleared = s.wave; projectiles = []; }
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
    }
    prepare();
    const needsMark = () => s.card === 'defense' && !mark && map.build.some(canMark);
    return Object.assign(s,{tick,available,open,range,swapBuy,canMark,needsMark,
      targetIds,worldTargets,targets,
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
        mark = {cell,id:active(cell)?.id,splash:splash(active(cell)?.tier)};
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
      place(cell,method='free'){
        if (!actions() || !open(cell) || !s.queue.length || !['free','buy','second'].includes(method)) return false;
        if (method === 'free' ? !s.free : s.paid >= s.cap || s.coins < price || (method === 'second' && !swapBuy())) return false;
        const [tier] = s.queue.splice(method === 'second' ? 1 : 0,1);
        s.board.set(cell,tower(tier));
        if (method === 'free') s.free--;
        else { s.paid++; credit('buy',-price); }
        return true;
      },
      merge(a,b){
        const p = active(a), q = active(b);
        if (!actions() || a === b || !p || p.tier !== q?.tier || p.tier === 8) return false;
        s.board.set(b,{...q,tier:q.tier+1,ready:Math.max(p.ready,q.ready)});
        s.board.delete(a);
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
        credit('order',order.coins);
        return true;
      },
      canRecycle(cell){return !!actions() && !recycled && !!active(cell);},
      recycle(cell){
        if (!s.canRecycle(cell)) return false;
        recycled = true;
        s.board.delete(cell);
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
        return true;
      },
      shock(){
        if (s.state !== 'battle' || s.energy !== 100 || usedShock) return false;
        const targets = s.enemies.filter(e => e.progress >= 0 && e.hp);
        if (!targets.length) return false;
        s.energy = 0; usedShock = true;
        const duration = s.phase === 2 && s.card === 'ritual' ? 4500 : 3000;
        for (const e of targets){
          hit(e,60);
          if (e.hp){
            const boss = e.kind === 'boss';
            e.progress = Math.max(0,e.progress-(boss ? .5 : 1));
            Object.assign(e,TD.routePoint(map,e.progress));
            slows(e,boss ? .25 : .5,duration);
          }
        }
        s.enemies = s.enemies.filter(e => e.hp);
        return true;
      }
    });
  }
  return {create,stages,tracks,step,price};
})(HauntedDefense);
