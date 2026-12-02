var TrialEffects = (function(){
  const colors = {wind:0xffae6d,spray:0x9fe385,pulse:0x96edff,blast:0xff9473,
    bite:0xdb9aff,ray:0xc2dcff,head:0xffc073,ward:0xe9aaff};
  let pixel;
  if (location.protocol !== 'file:') import('./trial-pixelfx.mjs').then(mod=>{pixel=mod;})
    .catch(error=>console.error('Unable to load pixelfx:',error));

  function create(group,xy,camera){
    const root = new THREE.Group(), frames = new Map(), owned = [];
    group.add(root);
    const materials = {};
    for (const [kind,color] of Object.entries(colors)){
      const m = new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8,depthWrite:false,side:THREE.DoubleSide});
      materials[kind] = m;owned.push(m);
    }
    const geometry = (shape) => { owned.push(shape);return shape; };
    const cone = angle => geometry(new THREE.RingGeometry(.8,1,16,1,-angle*Math.PI/360,angle*Math.PI/180));
    const wedges = {2:cone(80),8:cone(100)};
    const plane = geometry(new THREE.PlaneGeometry(1,1));
    const trail = geometry(new THREE.BoxGeometry(.025,.025,1));
    const plotRing = geometry(new THREE.RingGeometry(.977,1,48));
    const dot = geometry(new THREE.BoxGeometry(.15,.06,.15));
    function flat(geo,material){
      const m = new THREE.Mesh(geo,material);m.rotation.x=-Math.PI/2;return m;
    }
    function ground(m,p,y=.09){m.position.copy(xy(p));m.position.y=y;}
    const pixelKinds = ['ray','spray','pulse','blast','offer','coin'];
    function frame(shot,kind){
      const view = new THREE.Group(), mat = materials[kind];
      let model, marker, sprite;
      if (kind === 'head'){
        model = ShopVisuals.item(7).userData.parts.skull;
        model.position.set(0,0,0);model.scale.setScalar(.85);
        marker = flat(plotRing,mat);ground(marker,shot.center);
        marker.scale.setScalar(shot.radius);view.add(marker,model);
      } else if (pixelKinds.includes(kind)){
        const fxMat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide});
        sprite=new THREE.Mesh(plane,fxMat);
        sprite.visible=false;
        if (kind==='ray' || kind==='pulse') sprite.rotation.x=-Math.PI/2;
        else sprite.quaternion.copy(camera.quaternion);
        view.add(sprite);
        if (kind!=='coin' && kind!=='offer'){
          marker=kind==='ray' ? new THREE.Mesh(dot,mat) : flat(plotRing,mat);
          marker.scale.setScalar(kind==='ray' ? 1 : kind==='blast' ? shot.radius : shot.reach);
          view.add(marker);
        }
      } else if (kind === 'wind'){
        for (const scale of [.48,.73,1]){
          const arc = flat(wedges[shot.tier],mat);
          arc.rotation.z=-Math.atan2(shot.axis.r,shot.axis.c);
          arc.scale.setScalar(shot.reach*scale);view.add(arc);
        }
        ground(view,shot.origin);
      } else if (kind === 'bite'){
        model = new THREE.Mesh(trail,mat);view.add(model);
        const to = xy(shot.center), from = xy(shot.origin);
        model.position.copy(from.clone().lerp(to,.5));model.position.y=.38;
        model.rotation.y = Math.atan2(to.x-from.x,to.z-from.z);
        model.scale.z = from.distanceTo(to);
      }
      root.add(view);
      return {view,model,sprite,marker};
    }
    function remove(entry){
      root.remove(entry.view);
      entry.sprite?.material.dispose();
    }
    const aim = flat(plotRing,materials.head), line = new THREE.Mesh(trail,materials.ray);
    const blockade = [new THREE.Mesh(dot,materials.ward),new THREE.Mesh(dot,materials.ward)];
    root.add(aim,line,...blockade);
    const pickups=[];
    let rewardId=0, rewardTime=0, previous=null;
    function pickup(kind,origin){
      if (!pixel) return;
      pickups.push({kind,origin,id:`reward-${++rewardId}`,start:rewardTime,
        until:rewardTime+pixel.cues[kind].duration});
      if (pickups.length>4) pickups.shift();
    }
    function draw(run,selected,motion,alpha,time){
      const p=run.available(selected) && run.board.get(selected), range=run.range(selected);
      const {map} = run, now=run.time+(run.state==='battle'?alpha*50:0);
      aim.visible=!!p && (!run.coverageRing || !!wedges[p.tier]);line.visible=!!p && p.tier===4;
      if (p){
        const origin={r:HauntedDefense.row(selected,map),c:HauntedDefense.col(selected,map)};
        const a=p.aim ? Math.atan2(p.aim.r-origin.r,p.aim.c-origin.c) : Math.PI/2;
        const coneShape=wedges[p.tier];
        aim.geometry=coneShape || plotRing;
        ground(aim,origin,.07);aim.scale.setScalar(range);aim.rotation.z=coneShape ? -a : 0;
        if (line.visible){
          const to={r:origin.r+Math.sin(a)*range*.5,c:origin.c+Math.cos(a)*range*.5};
          ground(line,to,.09);line.rotation.y=Math.PI/2-a;line.scale.set(.9,1,range);
        }
      }
      if (previous!=null && run.state!=='paused') rewardTime+=Math.max(0,Math.min(50,time-previous));
      previous=time;
      while(pickups[0]?.until<=rewardTime) pickups.shift();
      const shots = [...run.combat.effects.filter(s=>s.kind==='head'||s.kind==='ray'),...run.combat.visuals,...pickups];
      const visible = new Set(shots.map(e=>e.id));
      for (const [id,entry] of frames) if (!visible.has(id)){
        remove(entry);frames.delete(id);
      }
      for (const shot of shots){
        let entry=frames.get(shot.id);
        if (!entry){entry=frame(shot,shot.kind);frames.set(shot.id,entry);}
        const {model,view,sprite,marker} = entry;
        const age=Math.max(0,now-shot.start);
        if (shot.kind==='head'){
          const f=Math.min(1,age/(shot.at-shot.start));
          model.visible=motion;
          model.position.copy(xy(shot.origin)).lerp(xy(shot.center),f);
          model.position.y=.38+(.85*4*f*(1-f));
          model.rotation.y=f*6;
        } else if (sprite){
          const {kind,origin,axis}=shot, flying=kind==='ray', reward=kind==='offer'||kind==='coin';
          const elapsed=reward ? rewardTime-shot.start : age;
          const duration=flying ? shot.reach/.008 : shot.until-shot.start;
          const f=Math.max(0,Math.min(1,elapsed/duration));
          const d=flying ? shot.reach*f : 0;
          const pos=flying ? {r:origin.r+axis.r*d,c:origin.c+axis.c*d} : shot.center || origin;
          ground(view,pos,flying ? .26 : .09);
          if (flying) view.rotation.y=-Math.atan2(axis.r,axis.c);
          if (marker) marker.visible=!pixel || !motion && !flying;
          if (pixel){
            const cue=pixel.cues[kind], [w,h,x,y]=cue.box;
            const unit=cue.px*(flying || reward ? 1 : shot.radius || shot.reach);
            sprite.visible=true;
            sprite.scale.set(w*unit,h*unit,1);
            if (cue.flat) sprite.position.set((x+w/2)*unit,0,(y+h/2)*unit);
            else {
              sprite.quaternion.copy(camera.quaternion);
              sprite.position.set((x+w/2)*unit,-(y+h/2)*unit,0).applyQuaternion(camera.quaternion);
            }
            const texture=pixel.sample(kind,f,motion);
            if (sprite.material.map!==texture){
              if (!sprite.material.map) sprite.material.needsUpdate=true;
              sprite.material.map=texture;
            }
            sprite.material.opacity=motion ? Math.min(1,(1-f)*3.2) : .6;
          }
        }
      }
      const h=run.combat.possession;
      const block=h?.start!=null && HauntedDefense.routePoint(map,Math.max(0,h.host.progress-.35));
      for (const [index,marker] of blockade.entries()){
        marker.visible=!!block;
        if (block){ground(marker,block,.12);marker.position.x+=(index ? .12 : -.12);marker.rotation.y=Math.PI/4;}
      }
    }
    return {draw,pickup,clear(){
      for (const entry of frames.values()) remove(entry);
      group.remove(root);owned.forEach(item=>item.dispose());
    }};
  }
  return {create};
})();
