/* Classic-only asset preparation. All source art is bundled locally. */
var ClassicArt=(function(){
  var batFrames=[],guestFrames=[],ravenFrames=[],surfaces=[];
  var names=['candle','pumpkin','bat-candy','ghost-cookie','witch-potion','haunted-lantern','skull-cake','golden-pumpkin'];
  var enemySpans={imp:1.47,heavy:1.71,flying:1.53,elite:1.76,boss:2.46,
    cat:1.48,raven:1.49,skeleton:1.48,zombie:1.67,scarecrow:1.54,specter:1.51,vampire:1.57};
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
    var [items,bats,guests,raven]=await Promise.all([
      Promise.all(names.map(name=>decode(assets.sprites[name]))),
      Promise.all(assets.actors.imp.map(decode)),
      Promise.all(assets.actors.customer.map(decode)),
      decode('data:image/png;base64,'+HAUNTED_SCENERY.sheets.raven),
      ...Object.values(sheets).map(decode)
    ]);
    surfaces=items.map(surface);
    batFrames=bats;guestFrames=guests;ravenFrames=[1,2,3,4,5,6].map(i=>[raven,[i%3*32+4,Math.floor(i/3)*32+7,24,16]]);
  }
  function cast(capture){
    var frames={},stride=[0,.18,.37,.55,.74,.92];
    var shades={imp:0xf6a486,heavy:0xc5b7a0,elite:0xc3a4ef,boss:0xe8b4f9};
    function bakeRelief(image,rect,palette){
      var model=relief(image,rect,palette),result=capture(model,[.52,.45,3],.63,64,true);
      model.geometry.dispose();model.material.dispose();return result;
    }
    for(var kind of ['imp','heavy','elite','boss','cat','skeleton','zombie','scarecrow','specter','vampire']){
      var rig=TrialActors.create(kind==='specter'?'ghost':kind);
      var tint=null,crown=null;
      if(shades[kind])rig.body.traverse(function(mesh){
        if(!mesh.isMesh)return;
        if(!tint){tint=mesh.material.clone();tint.color.setHex(shades[kind]);}
        mesh.material=tint;
      });
      if(kind==='elite'||kind==='boss'){
        crown=new THREE.Mesh(new THREE.BoxGeometry(.31,.068,.22),new THREE.MeshStandardMaterial({
          color:kind==='boss'?0xffd77d:0xca9df7,roughness:.49,metalness:.15
        }));
        crown.position.set(0,.114,0);rig.head.add(crown);
        for(var x of [-.12,0,.12]){
          var gem=new THREE.Mesh(crown.geometry,crown.material);
          gem.position.set(x,.048,.086);gem.scale.set(.22,1.35,.29);crown.add(gem);
        }
      }
      frames[kind]=stride.map(function(distance,i){
        TrialActors.pose(rig,distance,i/7,true,true);
        return capture(rig.body,[-.72,.5,3],.63,64,true);
      });
      if(crown){crown.geometry.dispose();crown.material.dispose();}
      tint?.dispose();
    }
    frames.flying=batFrames.map(image=>bakeRelief(image,[],[0x231f39,0x674769,0xb870a0,0xf7c797]));
    frames.customer=guestFrames.map(image=>bakeRelief(image,[],[0x373049,0x85809e,0xc5c0db,0xffeed6]));
    frames.raven=ravenFrames.map(([image,rect])=>bakeRelief(image,rect,[0x202235,0x4d5373,0x8796b2,0xe9cf99]));
    return frames;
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
  return {prepare:prepare,cast:cast,surface:tier=>surfaces[tier-1],enemySpans:enemySpans,effect:effect};
})();
