var TrialEffects = (function(){
  const colors = {spray:0x9fe385,pulse:0x96edff,blast:0xff9473,
    flame:0xff9473,ray:0xc2dcff,head:0xffc073,ward:0xe9aaff};
  let pixel;
  // Live pixelfx frames over http(s); the prebuilt atlas for file:// or whenever the module graph fails to load
  // (e.g. a host that drops `_lib.js` files). Without one of the two, wind casts would have nothing to draw.
  if (location.protocol !== 'file:') import('./trial-pixelfx.mjs').then(mod=>{pixel=mod;})
    .catch(error=>{console.warn('pixelfx module unavailable, using attack atlas:',error);loadAtlas();});
  else loadAtlas();
  function loadAtlas(){
    const script=document.createElement('script');
    script.src='vendor/assets/attack-atlas.js';
    script.onload=()=>{
      const {url,width,height,samples,cues}=AttackAtlas;
      new THREE.TextureLoader().load(url,atlas=>{
        atlas.magFilter=atlas.minFilter=THREE.NearestFilter;
        atlas.encoding=THREE.sRGBEncoding;atlas.generateMipmaps=false;
        const cache=new Map();
        pixel={cues,sample(kind,progress,motion){
          const count=cues[kind].samples||samples;
          const index=motion?Math.floor(Math.max(0,Math.min(1,progress))*(count-1)):Math.floor(count/3);
          const key=`${kind}:${index}`;
          if(!cache.has(key)){
            const {box:[w,h],top}=cues[kind], texture=atlas.clone();
            texture.repeat.set(w/width,h/height);
            texture.offset.set(index*w/width,1-(top+h)/height);
            cache.set(key,texture);
          }
          return cache.get(key);
        }};
      });
    };
    document.head.appendChild(script);
  }

  function windHeadings(combat,now){
    const headings=new Map();
    for(const shot of combat.effects) if(shot.tier===2||shot.tier===8)
      headings.set(shot.source,Math.atan2(shot.axis.c,shot.axis.r));
    for(const shot of combat.visuals) if(shot.kind==='wind'&&now-shot.start<=100)
      headings.set(shot.source,Math.atan2(shot.axis.c,shot.axis.r));
    return headings;
  }
  function create(group,xy,camera,windTower,surface){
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
    const mouth=new THREE.Vector3(), windDepth=new THREE.Vector3();
    const pixelKinds = ['flame','wind','ray','spray','pulse','blast','offer','coin'];
    function frame(shot,kind){
      const view = new THREE.Group(), mat = materials[kind];
      view.name=`Attack FX: ${kind==='wind' ? (shot.tier===8 ? 'gale' : 'gust') : kind}`;
      let model, marker, sprite;
      if (kind === 'head'){
        model = ShopVisuals.item(7).userData.parts.skull;
        model.position.set(0,0,0);model.scale.setScalar(.85);
        if(!shot.manual){
          marker = flat(plotRing,mat);ground(marker,shot.center);
          marker.scale.setScalar(shot.radius);view.add(marker);
        }
        view.add(model);
      } else if (kind === 'bat'){
        model=ShopVisuals.item(3);
        view.scale.setScalar(.54);view.add(model);
      } else if (pixelKinds.includes(kind)){
        // Keep a wind cast readable even when its muzzle is next to tall scenery.
        const fxMat=new THREE.MeshBasicMaterial({transparent:true,depthTest:kind!=='wind',fog:kind!=='wind',
          depthWrite:false,side:THREE.DoubleSide});
        sprite=new THREE.Mesh(plane,fxMat);
        if (kind==='wind') sprite.renderOrder=10;
        sprite.visible=false;
        if (['flame','ray','pulse'].includes(kind)) sprite.rotation.x=-Math.PI/2;
        else sprite.quaternion.copy(camera.quaternion);
        view.add(sprite);
        if (!shot.manual && !['coin','offer','flame','wind'].includes(kind)){
          marker=kind==='ray' ? new THREE.Mesh(dot,mat) : flat(plotRing,mat);
          marker.scale.setScalar(kind==='ray' ? 1 : kind==='blast' ? shot.radius : shot.reach);
          view.add(marker);
        }
      }
      root.add(view);
      return {view,model,sprite,marker};
    }
    function remove(entry){
      root.remove(entry.view);
      entry.sprite?.material.dispose();
    }
    const aim = flat(plotRing,materials.head), line = new THREE.Mesh(trail,materials.ray);
    aim.name='Tower range guide';line.name='Tower line guide';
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
      const inspecting=!!p && !(run.state==='battle' && p.aim?.hp>0);
      aim.visible=inspecting && (!run.coverageRing || !!wedges[p.tier]);line.visible=inspecting && p.tier===4;
      if (inspecting){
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
        } else if (shot.kind==='bat'){
          const f=motion ? Math.min(1,age/(shot.until-shot.start)) : .65;
          ground(view,{r:shot.origin.r+(shot.center.r-shot.origin.r)*f,c:shot.origin.c+(shot.center.c-shot.origin.c)*f},
            .27+.24*Math.sin(Math.PI*f));
          view.rotation.y=Math.atan2(shot.center.c-shot.origin.c,shot.center.r-shot.origin.r);
          ShopVisuals.pose(model,3,age/550,-Infinity,motion);
        } else if (sprite){
          const {kind,origin,axis}=shot, ray=kind==='ray', fire=kind==='flame', wind=kind==='wind';
          const reward=kind==='offer'||kind==='coin';
          const elapsed=reward ? rewardTime-shot.start : age;
          const duration=ray ? Math.max(50,shot.reach/.008) : shot.until-shot.start;
          const f=Math.max(0,Math.min(1,elapsed/duration));
          const d=shot.reach*f, travel=fire ? (motion?Math.min(1,f*1.67):.7) : 0;
          const pos=ray ? {r:origin.r+axis.r*d,c:origin.c+axis.c*d} :
            fire ? {r:origin.r+(shot.center.r-origin.r)*travel,c:origin.c+(shot.center.c-origin.c)*travel} :
            wind ? origin : shot.center || origin;
          ground(view,pos,ray||fire ? .32 : .12);
          let growth=1;
          if (wind){
            // Snapshot the muzzle so a sale or a turn cannot move a tornado already in flight.
            if (!entry.launch){
              const rig=windTower(shot);
              entry.launch=rig ? root.worldToLocal(ShopVisuals.windMouth(rig,shot.tier,mouth)).clone() :
                view.position.clone().add(mouth.set(axis.c*.36,.08,axis.r*.36));
            }
            const progress=motion ? f : .48;
            const travel=Math.max(0,shot.reach-.38)*(1-(1-progress)**1.35);
            view.position.copy(entry.launch);
            view.position.x+=axis.c*travel;view.position.z+=axis.r*travel;
            view.position.y+=(.02-entry.launch.y)*Math.min(1,progress*3.4);
            growth=.62+.38*Math.min(1,progress*7);
          }
          if (ray||fire) view.rotation.y=-Math.atan2(axis.r,axis.c);
          if (marker) marker.visible=!pixel || !motion && !ray;
          if (pixel){
            const name=wind ? (shot.tier===8?'gale':'gust') : kind;
            const cue=pixel.cues[name], [w,h,x,y]=cue.box;
            let unit=cue.px*(ray||fire||reward ? 1 : shot.manual ? .55 : shot.radius||shot.reach);
            if(wind){
              // Only the funnel is opaque enough to read, not the full atlas frame.
              const depth=camera.isOrthographicCamera ? 1 :
                -root.localToWorld(windDepth.copy(view.position)).applyMatrix4(camera.matrixWorldInverse).z;
              const minUnit=(shot.tier===8?53:46)*2*depth/
                (surface.clientHeight*camera.projectionMatrix.elements[5]*112);
              unit=Math.max(cue.px,Math.min(.043,minUnit))*growth;
            }
            sprite.visible=true;
            sprite.scale.set(w*unit,h*unit,1);
            if (cue.flat) sprite.position.set((x+w/2)*unit,0,(y+h/2)*unit);
            else {
              sprite.quaternion.copy(camera.quaternion);
              sprite.position.set((x+w/2)*unit,-(y+h/2)*unit,0).applyQuaternion(camera.quaternion);
            }
            const texture=pixel.sample(name,f,motion);
            if (sprite.material.map!==texture){
              if (!sprite.material.map) sprite.material.needsUpdate=true;
              sprite.material.map=texture;
            }
            sprite.material.opacity=motion ? Math.min(1,(1-f)*(wind ? 5 : 3.2)) : wind ? .8 : .6;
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
  return {create,windHeadings};
})();
