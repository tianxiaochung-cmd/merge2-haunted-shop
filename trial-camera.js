var TrialCamera = (function(){
  const clamp = THREE.MathUtils.clamp;
  function gestures(field,controls,view,select){
    const pointers = new Map(), rotate = controls.querySelector('#view-rotate');
    const box = controls.querySelector('#target-box'), marquee = field.querySelector('#target-marquee');
    let dragging = false, multi = false, suppressClick = false;
    const angleMode = () => rotate.getAttribute('aria-pressed') === 'true';
    const boxMode = () => box.getAttribute('aria-pressed') === 'true';
    const allowed = e => e.target.closest('canvas,.plot,.battle-target') || e.target === field;
    const listen = (type,fn,opts) => field.addEventListener(type,fn,opts);
    function settle(){
      dragging = multi = false;
      marquee.hidden = true;
      field.removeAttribute('data-dragging');
    }
    function cancel(){
      if (pointers.size) suppressClick = true;
      const active = [...pointers];
      pointers.clear(); settle();
      for (const [id,p] of active) if (p.target.hasPointerCapture(id)) p.target.releasePointerCapture(id);
    }
    function finish(e){
      const p = pointers.get(e.pointerId);
      if (p?.box && dragging && !multi) select(p.startX,p.startY,e.clientX,e.clientY);
      if (pointers.delete(e.pointerId) && !pointers.size) settle();
    }
    function mode(value){
      cancel();
      rotate.setAttribute('aria-pressed',value === 'rotate');
      box.setAttribute('aria-pressed',value === 'box');
      field.toggleAttribute('data-rotating',value === 'rotate');
      field.toggleAttribute('data-box-select',value === 'box');
    }
    listen('pointerdown',e=>{
      if (!allowed(e) || ![0,2].includes(e.button) || pointers.size >= 2) return;
      const touch = e.pointerType === 'touch';
      if (pointers.size && (!touch || !pointers.values().next().value.touch)) return;
      if (!pointers.size) suppressClick = false;
      const turn = e.button===2 || e.shiftKey || angleMode();
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,touch,target:e.target,turn,
        startX:e.clientX,startY:e.clientY,box:!turn && boxMode()});
      e.target.setPointerCapture(e.pointerId);
      if (pointers.size === 2){
        multi = suppressClick = true;
        marquee.hidden = true;
        field.setAttribute('data-dragging','');
      }
    });
    listen('pointermove',e=>{
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX-p.x, dy = e.clientY-p.y;
      if (multi){
        const other = [...pointers.values()].find(q=>q!==p);
        if (other){
          const before = Math.hypot(p.x-other.x,p.y-other.y);
          const after = Math.hypot(e.clientX-other.x,e.clientY-other.y);
          if (before>8 && after>8) view.zoom(before/after);
          view.pan(dx/2,dy/2);
        }
      } else {
        if (!dragging && Math.hypot(dx,dy)<8) return;
        dragging = suppressClick = true;
        field.setAttribute('data-dragging','');
        if (p.turn) view.orbit(dx,dy);
        else if (p.box){
          const bounds = field.getBoundingClientRect();
          marquee.style.left = `${Math.min(p.startX,e.clientX)-bounds.left}px`;
          marquee.style.top = `${Math.min(p.startY,e.clientY)-bounds.top}px`;
          marquee.style.width = `${Math.abs(e.clientX-p.startX)}px`;
          marquee.style.height = `${Math.abs(e.clientY-p.startY)}px`;
          marquee.hidden = false;
        }
        else view.pan(dx,dy);
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    listen('pointerup',finish);
    for (const type of ['pointercancel','lostpointercapture']) listen(type,e=>{
      if (pointers.has(e.pointerId)) cancel();
    });
    // The plot button still handles taps; a captured drag must not activate it on release.
    listen('click',e=>{
      if (suppressClick && e.detail!==0){e.preventDefault();e.stopImmediatePropagation();}
    },true);
    listen('contextmenu',e=>{if(allowed(e))e.preventDefault();});
    listen('wheel',e=>{
      if(!allowed(e))return;
      e.preventDefault();
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?field.clientHeight:1);
      view.zoom(Math.exp(clamp(pixels,-240,240)*.0016));
    },{passive:false});
    controls.querySelector('#view-in').onclick=()=>view.zoom(.82);
    controls.querySelector('#view-out').onclick=()=>view.zoom(1/.82);
    controls.querySelector('#view-reset').onclick=()=>{mode();view.reset();};
    rotate.onclick=()=>mode(angleMode()?null:'rotate');
    box.onclick=()=>mode(boxMode()?null:'box');
    controls.addEventListener('keydown',e=>{
      const d={ArrowLeft:[-40,0],ArrowRight:[40,0],ArrowUp:[0,-40],ArrowDown:[0,40]}[e.key];
      if(!d)return;
      e.preventDefault();
      if(e.shiftKey || angleMode())view.orbit(...d);
      else view.pan(...d);
    });
    return {cancel,reset:()=>mode()};
  }

  function create(camera,center,frame,map,reproject){
    const v = new THREE.Vector3(), target = new THREE.Vector3();
    let x=0,z=0,azimuth=0,tilt=null,scale=1,half=1,width=0,height=0;
    const initialTilt=()=>Math.atan2(9.1,height<420?19:16);
    function aim(x,z,azimuth,pitch){
      const horizontal=21*Math.sin(pitch);
      target.set(center.x+x,0,center.z+z);
      camera.position.set(target.x+horizontal*Math.sin(azimuth),21*Math.cos(pitch),target.z+horizontal*Math.cos(azimuth));
      camera.lookAt(target); camera.updateMatrixWorld();
    }
    function draw(){
      if(!width || !height)return;
      aim(x,z,azimuth,tilt??initialTilt());
      camera.zoom=1/scale;
      camera.updateProjectionMatrix();
      reproject(half*scale,height);
    }
    return {
      resize(w,h){
        if(!w || !h)return;
        width=w;height=h;
        aim(0,0,0,initialTilt());
        let u=0,d=0;
        for(const p of frame)for(const y of [-.1,1.35]){
          v.copy(p);v.y=y;v.applyMatrix4(camera.matrixWorldInverse);
          u=Math.max(u,Math.abs(v.x));d=Math.max(d,Math.abs(v.y));
        }
        const aspect=w/h;
        half=Math.max(d+1.05,(u+1.06)/aspect);
        camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;
        draw();
      },
      zoom(factor){scale=clamp(scale*factor,.54,1.22);draw();},
      pan(dx,dy){
        const unit=2*half*scale/height;
        const side=-dx*unit,depth=-dy*unit/Math.max(.42,Math.cos(tilt??initialTilt()));
        x=clamp(x+side*Math.cos(azimuth)+depth*Math.sin(azimuth),-map.width*.44,map.width*.44);
        z=clamp(z+depth*Math.cos(azimuth)-side*Math.sin(azimuth),-map.height*.44,map.height*.44);
        draw();
      },
      orbit(dx,dy){
        azimuth=(azimuth-dx*.008)%(Math.PI*2);
        tilt=clamp((tilt??initialTilt())-dy*.008,.15,1.25);
        draw();
      },
      reset(){x=z=azimuth=0;tilt=null;scale=1;draw();}
    };
  }
  return {create,gestures};
})();
