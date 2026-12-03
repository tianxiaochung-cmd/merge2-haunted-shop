var TrialCombat = (function(TD){
  const step = 50, epsilon = 1e-8;
  const windVisualMs = {2:1300,8:1450};
  const rules = [
    null,
    {reach:1.50,cool:1000,windup:150},
    {reach:2.25,cool:4000,windup:250,angle:80},
    {reach:2.75,cool:1600,windup:250},
    {reach:3.30,cool:1200,width:.27,speed:8},
    {reach:2.50,cool:4500,windup:300},
    {reach:2.50,cool:3000,windup:300},
    {reach:2.35,cool:2500,radius:1.15},
    {reach:3.60,cool:5500,windup:350,angle:100}
  ];
  const gateTiers = [1,3,4,7,8];
  const reviewed = {hold:5000,pulse:3000,throwHead:true};
  const distance2 = (a,b) => (a.r-b.r)**2+(a.c-b.c)**2;
  const inside = (a,b,r) => distance2(a,b) <= r*r+epsilon;
  const order = (a,b) => b.progress-a.progress || a.id-b.id;
  const roundTime = ms => Math.ceil(ms/step-epsilon)*step;
  const point = e => ({r:e.r,c:e.c});
  function direction(a,b){
    const length = Math.sqrt(distance2(a,b));
    return length > epsilon ? {r:(b.r-a.r)/length,c:(b.c-a.c)/length} : {r:0,c:1};
  }
  function cone(shot,e){
    if (!inside(shot.origin,e,shot.reach)) return false;
    const length = Math.sqrt(distance2(shot.origin,e));
    const {origin,axis} = shot;
    return (e.r-origin.r)*axis.r+(e.c-origin.c)*axis.c >=
      length*Math.cos(rules[shot.tier].angle*Math.PI/360)-epsilon;
  }

  function create(s,active,profile={}){
    const config = {...reviewed,...profile};
    const {map} = s, end = map.path.length-1;
    const effects = [], visuals = [];
    const stats = {tiers:rules.slice(1).map(() => ({casts:0,hits:0,damage:0})),
      possessions:0,blockedMs:0,followerMs:0,bites:0,counters:0};
    let hold, gapUntil = 0, lastBlockTick = -1, id = 0;
    const arrived = profile.arrived || (e => e.progress >= 0);
    const spawned = e => e.hp > 0 && !e.escaped && arrived(e);
    const enemy = e => spawned(e) && !(hold?.start != null && hold.host === e);
    const targetable = e => e.type ? e.hp > 0 : enemy(e);
    const living = () => s.enemies.filter(enemy).sort(order);
    const source = shot => active(shot.cell) === shot.source;
    const kind = e => e.combatKind || e.kind;
    const blockers = e => kind(e) !== 'flying' && e.kind !== 'boss';
    const ground = e => kind(e) !== 'flying';
    const slows = (e,amount,duration) => e.slow.push({amount,until:s.time+duration});
    function hit(e,n,tier,allowHost=false,shot){
      if (!(allowHost ? spawned(e) : targetable(e))) return false;
      // Optional per-tier damage scaling for raiders (classic mode); scenery targets keep base damage.
      if (tier && !e.type && profile.power) n *= profile.power(tier);
      const taken = Math.min(e.hp,n);
      if (profile.damage) profile.damage(e,taken,tier,shot);
      else {
        e.hp -= taken;
        if (e.type && taken > 0) e.lastHit = s.time;
      }
      if (tier && !e.type){
        stats.tiers[tier-1].damage += taken;
        stats.tiers[tier-1].hits++;
      }
      if (!e.hp) s.targetIds.delete(e.id);
      if (!e.type){
        if (e.kind === 'boss') s.bossHp = e.hp;
        if (!e.hp) s.kills++;
      }
      return true;
    }
    function signal(shot,kind,duration,index=0){
      visuals.push({...shot,id:++id,kind,start:s.time,until:s.time+duration,index});
    }
    function worldCue(shot){
      const {tier,origin,target,at} = shot, center = point(target);
      const travel = Math.max(100,at-s.time), reach = Math.sqrt(distance2(origin,target));
      const cue = [null,'flame','wind','bat','ray','spray','pulse','head','wind'][tier];
      signal({...shot,center,reach,at:s.time+travel,manual:true},cue,
        tier===4 ? Math.max(step,reach/rules[4].speed*1000) :
          windVisualMs[tier] || (tier===5||tier===6 ? 280 : travel));
    }
    function release(){
      if (!hold) return;
      if (hold.start != null) gapUntil = s.time+2500;
      hold = null;
    }
    function prune(){
      if (hold && !source(hold)) release();
      for (let i=effects.length-1;i>=0;i--) if (effects[i].needsSource && !source(effects[i])) effects.splice(i,1);
      for (let i=visuals.length-1;i>=0;i--) if ((visuals[i].until <= s.time) ||
        (visuals[i].needsSource && !source(visuals[i]))) visuals.splice(i,1);
    }
    function clear(){
      release();
      effects.length = visuals.length = 0;
      s.shots.length = 0;
      for (const p of s.board.values()) p.aim = null;
    }
    function behind(host,reach){
      return living().filter(e => e !== host && ground(e) &&
        host.progress-e.progress > epsilon && host.progress-e.progress <= reach+epsilon);
    }
    function canHost(shot,e){
      return enemy(e) && e.progress >= 0 && (kind(e) === 'imp' || kind(e) === 'heavy') &&
        end-e.progress > .65 && !e.possessed && inside(shot.origin,e,shot.reach) &&
        behind(e,1.20).some(e => e.progress >= 0 && blockers(e));
    }
    function ownership(){
      prune();
      if (!hold) return;
      const {host} = hold;
      if (hold.start != null){
        if (!spawned(host) || s.time >= hold.until) release();
      } else if (s.time >= hold.at){
        if (canHost(hold,host)){
          hold.start = s.time;
          hold.until = s.time+config.hold;
          hold.source.skill = s.time+7000;
          host.possessed = true;
          s.targetIds.delete(host.id);
          stats.possessions++;
        } else {
          hold.source.retry = s.time+600;
          release();
        }
      }
    }
    function bite(e){
      if (hit(e,6,3) && e.hp) slows(e,e.kind === 'boss' ? .05 : .20,600);
    }
    function counter(){
      if (hold?.start == null) return;
      const {host} = hold, age = s.time-hold.start;
      if (age > 0 && age%400 === 0){
        const target = behind(host,1.20)[0];
        if (target){
          bite(target);
          hold.biteAt = s.time;
          stats.bites++;
          signal({...hold,origin:point(host),target,center:point(target)},'bat',180);
        }
      }
      if (age > 0 && age%500 === 0){
        for (const e of behind(host,.65).slice(0,2)){
          hit(host,({imp:5,heavy:9,elite:13,boss:18})[kind(e)],0,true);
          stats.counters++;
          if (!host.hp){release();break;}
        }
      }
    }
    function frameBlock(host,progress=host?.progress){
      return host && {id:host.id,progress};
    }
    function blockedProgress(e,next,block){
      if (!block || !blockers(e) || e.id === block.id || (!profile.arrived && e.progress < 0) ||
        e.progress > block.progress+epsilon ||
        (Math.abs(e.progress-block.progress) <= epsilon && e.id < block.id)) return next;
      return Math.min(next,Math.max(e.progress,block.progress-.35));
    }
    function speed(e){
      const entrySpeed = profile.entrySpeed?.(e);
      if (entrySpeed != null) return entrySpeed;
      const field = e.progress>=0 && map.slow.includes(map.path[Math.floor(e.progress)]) ? .2 : 0;
      const wind = e.wind?.until > s.time ? e.wind.amount : 0;
      // The terminal tick expires movement drag, but the damage still runs at that time.
      const poison = e.poison?.until > s.time ? (e.kind === 'boss' ? .06 : .12) : 0;
      const cap = e.kind === 'boss' ? .25 : e.kind === 'elite' ? .45 : .60;
      return e.speed*(profile.pace?.() ?? 1)*
        (1-Math.min(cap,Math.max(field,wind,poison,...e.slow.filter(f => f.until > s.time).map(f => f.amount))));
    }
    function advance(e,block){
      const desired = e.progress+speed(e)*step/1000;
      return hold?.start != null && hold.host === e ? block.progress : blockedProgress(e,desired,block);
    }
    function retreat(host){
      // Use the same spacing as the forward queue; never push a follower or the host to make room.
      let limit=0, follower=null;
      for (const e of s.enemies){
        if (!enemy(e) || (!profile.queue && !blockers(e)) || e.progress<0) continue;
        const gap=host.progress-e.progress;
        if (gap>epsilon || Math.abs(gap)<=epsilon && e.id>host.id){
          limit=Math.max(limit,e.progress+.35);
          if(!follower||order(e,follower)<0)follower=e;
        }
      }
      const desired=Math.min(host.progress,Math.max(limit,host.progress-speed(host)*.15*step/1000));
      return profile.queue&&follower?TD.raidRetreat(map,host,desired,follower,follower.progress):desired;
    }
    function direct(shot,e,damage,bonus=false){
      return hit(e,damage*(bonus && shot.gate && e.progress >= end-3 ? 1.25 : 1),shot.tier);
    }
    function poisonTicks(){
      for (const e of s.enemies) if (e.poison?.at <= s.time){
        hit(e,3,5);
        if (e.poison.at === e.poison.until) delete e.poison;
        else e.poison.at += 600;
      }
    }
    function impact(shot,winds){
      const {tier,target,origin,reach} = shot;
      if (shot.kind === 'world'){
        const landed=target.life === shot.life && hit(target,TD.towers[tier].damage,tier,false,shot);
        if(landed && tier===7)signal({...shot,center:point(target),radius:.42,manual:true},'blast',280);
        return landed;
      }
      if (shot.needsSource && !source(shot)) return;
      if (tier === 1){
        if (inside(origin,target,reach)) direct(shot,target,4.5,true);
      } else if (tier === 2 || tier === 8){
        signal(shot,'wind',windVisualMs[tier]);
        for (const e of living()) if (cone(shot,e)){
          const primary = tier === 8 && e === target, boss = e.kind === 'boss';
          direct(shot,e,tier === 2 ? 4 : primary ? 72 : 8,primary);
          if (!e.hp || e.wind?.immune > s.time) continue;
          const amount = boss ? tier === 2 ? .15 : .20 : tier === 2 ? .50 : .55;
          const duration = tier === 2 ? 1300 : 1600, prior = winds.get(e);
          if (!prior || amount > prior.amount || (amount === prior.amount &&
            (duration > prior.duration || (duration === prior.duration && shot.source.id < prior.id))))
            winds.set(e,{amount,duration,id:shot.source.id});
        }
      } else if (tier === 5){
        signal(shot,'spray',400);
        for (const e of living()) if (!e.poison && inside(origin,e,reach)){
          e.poison = {at:s.time+600,until:s.time+3000};
        }
      } else if (tier === 6){
        signal(shot,'pulse',280,shot.index);
        for (const e of living()) if (inside(origin,e,reach)) direct(shot,e,12);
      } else if (tier === 7){
        signal(shot,'blast',350);
        for (const e of living()) if (inside(shot.center,e,shot.radius)){
          direct(shot,e,e === target ? 27 : 15,e === target);
        }
      }
    }

    // Intersect the advancing cross-section with the enemy's motion in this step.
    // Split at road corners (and the exit) so a chord cannot cut across a turn.
    function intersect(shot,e,next,from,to,fraction){
      const {axis,origin,reach} = shot;
      const along = p => (p.r-origin.r)*axis.r+(p.c-origin.c)*axis.c;
      const cuts = [0], delta = next-e.progress;
      if (delta > 0) for (let p=Math.floor(e.progress)+1;p<next&&p<=end;p++) cuts.push((p-e.progress)/delta);
      cuts.push(fraction);
      for (let i=1;i<cuts.length;i++){
        const a = cuts[i-1], b = Math.min(cuts[i],fraction);
        if (b < a || e.progress+delta*a > end+epsilon) break;
        const at = t => delta ? TD.routePoint(map,Math.min(end,e.progress+delta*t)) : e;
        const p = at(a), q = at(b), d0 = along(p)-(from+(to-from)*a), d1 = along(q)-(from+(to-from)*b);
        if (d0*d1 > 0 && Math.abs(d0) > epsilon && Math.abs(d1) > epsilon) continue;
        const mix = Math.abs(d0-d1) < epsilon ? 0 : Math.max(0,Math.min(1,d0/(d0-d1)));
        const contact = {r:p.r+(q.r-p.r)*mix,c:p.c+(q.c-p.c)*mix};
        if (Math.abs((contact.c-origin.c)*axis.r-(contact.r-origin.r)*axis.c) <= rules[4].width+epsilon &&
            inside(origin,contact,reach)) return {e,time:a+(b-a)*mix,progress:e.progress+delta*(a+(b-a)*mix)};
      }
    }
    function ray(shot,movement){
      const distance = rules[4].speed*step/1000;
      const from = (s.time-shot.start-step)*distance/step, to = from+distance;
      const fraction = Math.min(1,(shot.reach-from)/distance);
      const hits = living().filter(e => !shot.hit.has(e.id))
        .map(e => intersect(shot,e,movement.get(e),from,to,fraction))
        .filter(Boolean).sort((a,b) => a.time-b.time || a.e.id-b.e.id);
      for (const {e,progress} of hits){
        shot.hit.add(e.id);
        hit(e,9*(shot.gate && progress >= end-3 ? 1.25 : 1),4);
      }
      return to >= shot.reach-epsilon;
    }
    function advanceStep(onLeak){
      const before = frameBlock(hold?.start != null && hold.host);
      ownership();
      counter();
      // A living host's old queue resumes on the step after its timed release.
      poisonTicks();
      const winds = new Map();
      effects.sort((a,b) => a.at-b.at || a.source.id-b.source.id || a.id-b.id);
      const due = effects.filter(shot => shot.kind !== 'ray' && shot.at <= s.time);
      for (const shot of due) impact(shot,winds);
      for (const [e,f] of winds) if (e.hp) e.wind = {amount:f.amount,until:s.time+f.duration,
        immune:s.time+f.duration+2000};
      const block = hold?.start != null ? frameBlock(hold.host,retreat(hold.host)) :
        before && s.enemies.some(e => e.id === before.id && e.hp) ? before : null;
      const moving = s.enemies.filter(e => e.hp && !e.escaped &&
        (profile.moving ? profile.moving(e) : !profile.arrived || arrived(e))).sort(order);
      const movement = new Map();
      let leader;
      for (const e of moving){
        let next=advance(e,block);
        if(profile.queue && leader && next>e.progress && movement.get(leader)<end){
          next=TD.raidFollow(map,e,next,leader,movement.get(leader),step/1000);
        }
        movement.set(e,next);
        leader=e;
      }
      for (const shot of effects.slice()){
        if (shot.kind === 'ray' ? ray(shot,movement) : shot.at <= s.time){
          const index=effects.indexOf(shot);
          if (index>=0) effects.splice(index,1);
        }
      }
      for (const e of moving) if (e.hp && !e.escaped){
        e.slow = e.slow.filter(f => f.until > s.time);
        const next = movement.get(e);
        if (block && e.id !== block.id && next < e.progress+speed(e)*step/1000-epsilon){
          stats.followerMs += step;
          if (lastBlockTick !== s.time){stats.blockedMs += step;lastBlockTick = s.time;}
        }
        e.previousProgress=e.progress;
        if (next !== e.progress){
          e.progress = next;
          Object.assign(e,TD.routePoint(map,Math.min(end,next)));
        }
        if (e.progress >= end) onLeak(e);
      }
    }
    function start(range,perks){
      const raiders = living();
      const selected = s.targetIds.size ? [...raiders,...s.worldTargets].filter(e => s.targetIds.has(e.id) && targetable(e)) : [];
      for (const [cell,p] of [...s.board].sort((a,b) => a[1].id-b[1].id)){
        if (active(cell)!==p){p.aim = null;continue;}
        const {tier} = p, rule = rules[tier];
        const origin = {r:TD.row(cell,map),c:TD.col(cell,map)}, reach = range(cell);
        const reachable = e => targetable(e) && inside(origin,e,reach);
        const manual = selected.find(reachable);
        const target = manual || raiders.find(reachable);
        p.aim = hold?.source === p ? hold.host : target || null;
        if (!target || hold?.source === p || p.ready > s.time) continue;
        const {radius,gate} = perks(cell,p);
        const shot = {id:++id,cell,source:p,tier,origin,reach,target,axis:direction(origin,target),
          radius:tier === 7 ? rule.radius+(radius || 0) : 0,gate,start:s.time};
        const emit = () => {s.shots.push(shot);p.lastFire = s.time;};
        if (target.type){
          const old = TD.towers[tier];
          const timing = profile.worldTiming?.(old) || {interval:old.rate*1000,travel:old.type === 'beam' ? 0 : 150};
          p.ready = s.time+roundTime(timing.interval);
          Object.assign(shot,{kind:'world',at:s.time+roundTime(timing.travel),life:target.life});
          emit();
          worldCue(shot);
          if (shot.at === s.time) impact(shot);
          else effects.push(shot);
          continue;
        }
        if (tier === 3 && !hold && s.time >= gapUntil && s.time >= (p.skill || 0) && s.time >= (p.retry || 0)){
          const host = manual ? canHost(shot,manual) && manual : raiders.find(e => canHost(shot,e));
          if (host){
            p.aim = host;
            hold = {...shot,host,start:null,at:s.time+rule.windup};
            signal({...shot,center:point(host)},'bat',rule.windup);
            emit();
            stats.tiers[2].casts++;
            continue;
          }
        }
        p.ready = s.time+(tier === 6 ? config.pulse : rule.cool);
        emit();
        stats.tiers[tier-1].casts++;
        if (tier === 3){
          signal({...shot,center:point(target)},'bat',180);
          direct(shot,target,6,true);
          if (target.hp) slows(target,target.kind === 'boss' ? .05 : .20,600);
        } else if (tier === 4){
          effects.push({...shot,kind:'ray',at:s.time+step,hit:new Set()});
        } else if (tier === 6){
          [300,900,1500].forEach((delay,index) => effects.push({...shot,at:s.time+delay,index,needsSource:true}));
        } else if (tier === 7){
          const guess = Math.max(.20,Math.sqrt(distance2(origin,target))/6);
          const v = speed(target);
          const block = frameBlock(hold?.start != null && hold.host);
          const free = blockedProgress(target,target.progress+v*step/1000,block) > target.progress;
          const projected = TD.routePoint(map,Math.min(end,target.progress+(free ? v*guess : 0)));
          const center = config.throwHead && inside(origin,projected,reach) ? projected : point(target);
          const flight = config.throwHead ? roundTime(Math.max(200,Math.sqrt(distance2(origin,center))*1000/6)) : 350;
          effects.push({...shot,kind:'head',center,at:s.time+flight});
        } else {
          effects.push({...shot,at:s.time+rule.windup,needsSource:tier !== 1});
          if (tier===1)signal({...shot,center:point(target)},'flame',rule.windup+100);
        }
      }
    }
    return {hit,slows,enemy,targetable,advanceStep,start,prune,clear,effects,visuals,stats,
      get possession(){return hold;},get gapUntil(){return gapUntil;}};
  }
  return {create,rules,gateTiers,step};
})(HauntedDefense);
