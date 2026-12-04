/* Asset preparation. All source art is bundled locally. */
var ClassicArt=(function(){
  var guestFrames=[],surfaces=[],wingMeshes={},actorScales={},lampTexture;
  var names=['candle','pumpkin','bat-candy','ghost-cookie','witch-potion','haunted-lantern','skull-cake','golden-pumpkin'];
  var enemySpans={imp:.92,heavy:1,flying:.99,elite:1,boss:1.18,
    cat:.9,raven:.94,skeleton:.92,zombie:.98,scarecrow:.96,specter:.94,vampire:.98};
  var towerScale=.72;
  var shades={imp:0xf6a486,heavy:0xc5b7a0,elite:0xc3a4ef,boss:0xe8b4f9},tints={};
  var crownGeometry=new THREE.BoxGeometry(.31,.068,.22),crowns={};
  // Columns, frame count and size from the local pixelfx sprite-sheet exports.
  var effects={collect:[5,17,112,108],plasma:[5,21,224,200]};
  var sheets={collect:'vendor/assets/classic-collect-burst.png',plasma:'vendor/assets/classic-plasma-explosion.png'};
  async function decode(src){
    var image=new Image();image.src=src;await image.decode();return image;
  }
  function pixels(image,x=0,y=0,w=image.width,h=image.height){
    var canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    var ctx=canvas.getContext('2d');ctx.drawImage(image,x,y,w,h,0,0,w,h);
    return ctx.getImageData(0,0,w,h);
  }
  function surface(source,index){
    var {data,width,height}=pixels(source),canvas=document.createElement('canvas');
    var tones=['#fff1dc','#eeddc4','#e0cbd2','#ffefdb','#d5ebce','#efd8bc','#f5ded1','#ffebbf'];
    canvas.width=canvas.height=64;
    var ctx=canvas.getContext('2d');ctx.fillStyle=tones[index];ctx.fillRect(0,0,64,64);
    // The original sprite's pixel clusters tint the mesh; vertex colors still own the local palette.
    for(var y=0;y<64;y++)for(var x=0;x<64;x++){
      var sx=(x+Math.floor(y/16)*5)%width,sy=y%height,i=(sy*width+sx)*4;
      var value=(data[i]*.21+data[i+1]*.72+data[i+2]*.07)/255;
      var bright=value>.68&&data[i+3]>128,ink=!bright&&value<.43&&data[i+3]>128;
      if(!bright&&!ink&&(x*13+y*23+x*y)%29>1)continue;
      ctx.fillStyle=bright?'#fff7e040':ink?'#593e3d32':'#342c3920';
      ctx.fillRect(x,y,1,1);
    }
    var texture=new THREE.CanvasTexture(canvas);
    texture.encoding=THREE.sRGBEncoding;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestMipmapLinearFilter;
    return texture;
  }
  function relief(image,rect,palette){
    var {data,width,height}=pixels(image,...rect);
    var opaque=[];
    for(var y=0;y<height;y++)for(var x=0;x<width;x++){
      var i=(y*width+x)*4;
      if(data[i+3]>=128)opaque.push({x:x,y:y,r:data[i],g:data[i+1],b:data[i+2]});
    }
    var bottom=Math.max(...opaque.map(p=>p.y)),left=Math.min(...opaque.map(p=>p.x));
    var right=Math.max(...opaque.map(p=>p.x)),unit=1/Math.max(width,height);
    var box=new THREE.BoxGeometry(1,1,1),cube=box.toNonIndexed(),vertices=cube.attributes.position.array;
    var normals=cube.attributes.normal.array,position=[],normal=[],colors=[];
    opaque.forEach(function(p){
      var t=(p.r*.21+p.g*.72+p.b*.07)/255;
      var color=palette?new THREE.Color(palette[Math.min(palette.length-1,Math.floor(t*palette.length))]):
        new THREE.Color().setRGB(p.r/255,p.g/255,p.b/255).convertSRGBToLinear();
      var depth=unit*(1.2+2.6*t);
      for(var i=0;i<vertices.length;i+=3){
        position.push((p.x-(left+right)/2+vertices[i])*unit,(bottom-p.y+.5+vertices[i+1])*unit,(.5+vertices[i+2])*depth);
        normal.push(normals[i],normals[i+1],normals[i+2]);colors.push(color.r,color.g,color.b);
      }
    });
    box.dispose();cube.dispose();
    var geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,envMapIntensity:.12}));
  }
  async function prepare(){
    var assets=window.SHOP_ASSETS;
    var [items,bats,guests,flare]=await Promise.all([
      Promise.all(names.map(name=>decode(assets.sprites[name]))),
      Promise.all(assets.actors.imp.map(decode)),
      Promise.all(assets.actors.customer.map(decode)),
      decode(assets.particles.flare_01),
      prepareRaven(),
      ...Object.values(sheets).map(decode)
    ]);
    surfaces=items.map(surface);
    guestFrames=guests;
    wingMeshes.flying=bats.map(image=>relief(image,[],[0x231f39,0x674769,0xb870a0,0xf7c797]));
    lampTexture=new THREE.Texture(flare);lampTexture.needsUpdate=true;
    lampTexture.encoding=THREE.sRGBEncoding;lampTexture.magFilter=THREE.NearestFilter;
  }
  var ravenReady;
  function prepareRaven(){
    return ravenReady??=decode('data:image/png;base64,'+HAUNTED_SCENERY.sheets.raven).then(raven=>{
      wingMeshes.raven=[1,2,3,4,5,6].map(i=>relief(raven,[i%3*32+4,Math.floor(i/3)*32+7,24,16],
        [0x202235,0x4d5373,0x8796b2,0xe9cf99]));
    });
  }
  function cast(capture){
    return {customer:guestFrames.map(function(image){
      var model=relief(image,[],[0x373049,0x85809e,0xc5c0db,0xffeed6]);
      var result=capture(model,[.52,.45,3],.63,64,true);
      model.geometry.dispose();model.material.dispose();return result;
    })};
  }
  function actor(kind){
    var frames=wingMeshes[kind],rig=TrialActors.create(frames?'ghost':kind==='specter'?'ghost':kind);
    if(frames){
      rig.body.clear();rig.frames=frames.map(mesh=>mesh.clone());
      rig.frames.forEach(mesh=>{mesh.castShadow=true;});
      rig.body.add(...rig.frames);
    }else if(shades[kind])rig.body.traverse(function(mesh){
      if(!mesh.isMesh)return;
      if(!tints[kind]){tints[kind]=mesh.material.clone();tints[kind].color.setHex(shades[kind]);}
      mesh.material=tints[kind];
    });
    if(kind==='elite'||kind==='boss'){
      var crown=new THREE.Mesh(crownGeometry,crowns[kind]??=new THREE.MeshStandardMaterial({
        color:kind==='boss'?0xffd77d:0xca9df7,roughness:.49,metalness:.15
      }));
      crown.position.set(0,.114,0);rig.head.add(crown);
      for(var x of [-.12,0,.12]){
        var gem=new THREE.Mesh(crown.geometry,crown.material);
        gem.position.set(x,.048,.086);gem.scale.set(.22,1.35,.29);crown.add(gem);
      }
    }
    if(!actorScales[kind]){
      // Measure a complete gait before applying world heading or camera projection.
      var radius=0,low=Infinity,high=-Infinity,box=new THREE.Box3(),point=new THREE.Vector3();
      for(var i=0;i<48;i++){
        poseActor(rig,i*.034,i/24,true,true);
        rig.model.updateMatrixWorld(true);
        rig.body.traverse(function(mesh){
          if(!mesh.isMesh||!mesh.visible)return;
          if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
          box.copy(mesh.geometry.boundingBox);
          for(var x of [box.min.x,box.max.x])for(var y of [box.min.y,box.max.y])for(var z of [box.min.z,box.max.z]){
            point.set(x,y,z).applyMatrix4(mesh.matrixWorld);
            radius=Math.max(radius,Math.hypot(point.x,point.z));low=Math.min(low,point.y);high=Math.max(high,point.y);
          }
        });
      }
      var scale=enemySpans[kind]/Math.max(radius*2,high-low);
      actorScales[kind]={scale:scale,bottom:low*scale,top:high*scale,footprint:2*radius*scale};
    }
    rig.size=actorScales[kind];rig.model.scale.setScalar(rig.size.scale);
    poseActor(rig,0,0,false,false);
    return rig;
  }
  function poseActor(rig,distance,time,moving,motion,bite){
    if(!rig.frames){TrialActors.pose(rig,distance,time,moving,motion,bite);return;}
    var index=motion?Math.floor(time*9)%rig.frames.length:0;
    rig.body.position.y=.29+(motion?Math.sin(time*7)*.034:0);
    rig.body.rotation.x=moving&&motion?-.14:0;
    rig.frames.forEach((mesh,i)=>{mesh.visible=i===index;});
  }
  function effect(kind,parent,at,size,duration,animate){
    var [cols,count,w,h]=effects[kind],rows=Math.ceil(count/cols);
    var el=document.createElement('i');el.className='classic-fx';el.dataset.fx=kind;
    el.style.cssText=`left:${at.x}px;top:${at.y}px;width:${size}px;height:${size*h/w}px;`+
      `background-image:url(${sheets[kind]});background-size:${cols*100}% ${rows*100}%`;
    parent.appendChild(el);
    var frames=Array.from({length:count},(_,i)=>({
      backgroundPosition:`${(i%cols)/(cols-1)*100}% ${Math.floor(i/cols)/(rows-1)*100}%`,easing:'steps(1,end)'
    }));
    var motion=animate(el,frames,{duration:duration});
    motion.finished.then(()=>el.remove(),()=>el.remove());
  }
  return {prepare:prepare,prepareRaven:prepareRaven,cast:cast,surface:tier=>surfaces[tier-1],lampTexture:()=>lampTexture,
    actor:actor,poseActor:poseActor,enemySpans:enemySpans,towerScale:towerScale,effect:effect};
})();
