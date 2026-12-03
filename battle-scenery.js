/* Local low-poly scenery. Walkable paths and build positions stay clear of props. */
var BattleScenery=(function(){
  var themes=[
    ['road',0x272c2b,0xeaa658], ['grave',0x273934,0x87bcab],
    ['manor',0x352722,0xff9b52], ['grave',0x293840,0x9bc3d7],
    ['road',0x3b282d,0xf28471], ['castle',0x3c212b,0xf56b65],
    ['road',0x21363d,0x76d1ca], ['cave',0x233535,0x84dfc0],
    ['cave',0x30273d,0xca8cfa], ['castle',0x232b41,0x91b7ff],
    ['grave',0x34312a,0xc0b18e], ['castle',0x362c26,0xffbf73]
  ];
  var geometry={
    box:new THREE.BoxGeometry(1,1,1), ball:new THREE.IcosahedronGeometry(1,1),
    pole:new THREE.CylinderGeometry(.38,.5,1,6), roof:new THREE.ConeGeometry(.68,1,4)
  };
  var solid=new THREE.MeshStandardMaterial({roughness:.96});
  var glow=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false});
  var lightPlane=new THREE.PlaneGeometry(1,1),lampMaterials;
  var resolveAtlas,rejectAtlas;
  var atlasReady=new Promise(function(resolve,reject){resolveAtlas=resolve;rejectAtlas=reject;});
  var treeTexture=new THREE.TextureLoader().load('data:image/png;base64,'+HAUNTED_SCENERY.texture,resolveAtlas,undefined,rejectAtlas);
  treeTexture.encoding=THREE.sRGBEncoding;treeTexture.flipY=false;
  treeTexture.magFilter=THREE.NearestFilter;
  var bark=new THREE.MeshStandardMaterial({map:treeTexture,roughness:1,envMapIntensity:.06});
  geometry.brick=geometry.box;
  geometry.plank=geometry.box;
  geometry.fieldstone=geometry.ball;
  var masonry=new THREE.MeshStandardMaterial({map:PixelArt.material('brick'),roughness:1});
  var timber=new THREE.MeshStandardMaterial({map:PixelArt.material('wood'),roughness:1});
  var fieldstone=new THREE.MeshStandardMaterial({map:PixelArt.material('dirt'),roughness:1,flatShading:true});
  function unpack(data,Type){return new Type(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);}
  function modelGeometry([pos,normal,uv,index]){
    var mesh=new THREE.BufferGeometry();
    mesh.setAttribute('position',new THREE.BufferAttribute(unpack(pos,Float32Array),3));
    mesh.setAttribute('normal',new THREE.BufferAttribute(unpack(normal,Float32Array),3));
    mesh.setAttribute('uv',new THREE.BufferAttribute(unpack(uv,Float32Array),2));
    mesh.setIndex(new THREE.BufferAttribute(unpack(index,Uint16Array),1));
    return mesh;
  }
  var models={};
  Object.entries(HAUNTED_SCENERY.models).forEach(function([name,data]){
    models[name]={nodes:data.nodes,meshes:data.meshes.map(modelGeometry)};
    if(!name.startsWith('character-'))geometry[name]=models[name].meshes[0];
  });
  function character(kind){
    var data=models['character-'+kind];
    var nodes=data.nodes.map(function(spec){
      var node=spec.mesh===undefined?new THREE.Group():new THREE.Mesh(data.meshes[spec.mesh],bark);
      node.name=spec.name;
      if(spec.translation)node.position.fromArray(spec.translation);
      return node;
    });
    data.nodes.forEach(function(spec,i){for(var child of spec.children||[])nodes[i].add(nodes[child]);});
    return nodes[0];
  }
  var terrainColors={
    road:[0x233b36,0x443430,0xb27b55,0x52695a],
    grave:[0x24383a,0x354849,0x708174,0x537366],
    manor:[0x323932,0x4a342c,0xb6926a,0x7b795a],
    cave:[0x273547,0x32404f,0x677c91,0x537186],
    castle:[0x342e3d,0x42303d,0x9a7c87,0x786782]
  };
  function painter(){
    var groups={},dummy=new THREE.Object3D();
    function add(key,color,x,y,z,sx,sy,sz,rx,ry,rz,lit){
      dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);
      dummy.rotation.set(rx||0,ry||0,rz||0);dummy.updateMatrix();
      (groups[key+!!lit]||=([])).push([key,lit,dummy.matrix.clone(),color]);
    }
    function finish(){
      var group=new THREE.Group();
      Object.values(groups).forEach(function(parts){
        var key=parts[0][0];
        var material=models[key]?bark:key==='brick'?masonry:key==='plank'?timber:key==='fieldstone'?fieldstone:parts[0][1]?glow:solid;
        var mesh=new THREE.InstancedMesh(geometry[key],material,parts.length);
        if(models[key])mesh.name='Kenney '+key;
        parts.forEach(function(part,i){mesh.setMatrixAt(i,part[2]);mesh.setColorAt(i,new THREE.Color(part[3]));});
        group.add(mesh);
      });
      return group;
    }
    return {add:add,finish:finish};
  }
  function pumpkin(p,x,y,z,s){
    p('pumpkin-carved',0xffd49f,x,y,z,s*2.2,s*2.2,s*2.2,0,.18*Math.sin(x*17+z*4));
  }
  function tree(p,x,z,s,autumn,shade){
    p(autumn?'pine-fall-crooked':s>.85?'pine':'pine-crooked',shade,x,-.23,z,s*.84,s,s*.84,0,noise(x*7+z*13)*Math.PI*2);
  }
  function tower(p,x,z,h,w,stone,light){
    p('brick',stone,x,h*.5-.23,z,w,h,w);
    p('roof',stone,x,h+.32,z,w*1.25,1.16,w*1.25,0,Math.PI/4);
    p('box',light,x,h*.67,z+w*.504,w*.18,h*.19,.022,0,0,0,true);
    p('roof',light,x,h*.79,z+w*.506,w*.14,h*.11,.02,0,0,0,true);
  }
  function lamp(p,x,z,h,light,beams,yaw=0){
    var bx=x+Math.sin(yaw)*h*.202,bz=z+Math.cos(yaw)*h*.202,by=-.23+h*.86;
    p('lightpost-single',0xf2dad0,x,-.23,z,h*.74,h*.82,h*.74,0,yaw);
    p('box',light,bx,by,bz,.043*h,.085*h,.043*h,0,yaw,0,true);
    if(beams)beams.push({x:bx,y:by,z:bz,h:h,yaw:yaw,color:light});
  }
  function lampHeading(samples,x,z){
    var best=Infinity,yaw=0;
    for(var i=1;i<samples.length;i++){
      var a=samples[i-1],b=samples[i],dx=b.x-a.x,dz=b.z-a.z;
      var t=THREE.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
      var distance=(x-a.x-t*dx)**2+(z-a.z-t*dz)**2;
      if(distance<best){best=distance;yaw=Math.atan2(dx,dz);}
    }
    return yaw;
  }
  function lampEffects(group,beams,texture,surfaces){
    if(!beams.length)return;
    lampMaterials??=[.84,.66].map(opacity=>new THREE.MeshBasicMaterial({
      map:texture,transparent:true,opacity:opacity,blending:THREE.AdditiveBlending,
      depthWrite:false,side:THREE.DoubleSide,toneMapped:false
    }));
    var halo=new THREE.InstancedMesh(lightPlane,lampMaterials[0],beams.length*2);
    var pool=new THREE.InstancedMesh(lightPlane,lampMaterials[1],beams.length);
    halo.name='Lamp halos';pool.name='Lamp ground pools';
    var dummy=new THREE.Object3D(),ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
    function stamp(mesh,i,x,y,z,sx,sy,pitch,yaw,color){
      dummy.position.set(x,y,z);dummy.scale.set(sx,sy,1);dummy.rotation.set(pitch,yaw,0,'YXZ');
      dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new THREE.Color(color));
    }
    beams.forEach(function({x,y,z,h,yaw,color},i){
      stamp(halo,2*i,x,y,z,h*.98,h*.93,0,yaw,color);
      stamp(halo,2*i+1,x,y,z,h*.98,h*.93,0,yaw+Math.PI/2,color);
      ray.set(new THREE.Vector3(x,1,z),down);
      var ground=surfaces&&ray.intersectObjects(surfaces,false)[0];
      stamp(pool,i,x,(ground?.point.y??-.19)+.036,z,h*1.14,h*1.48,-Math.PI/2,yaw,color);
    });
    group.add(pool,halo);
  }
  function grave(p,x,z,s,stone,cross,y=-.22){
    p('box',0x242a2b,x,y,z,.58*s,.14,.86*s);
    p('box',stone,x,y+.06+.20*s,z,.42*s,.68*s,.14*s,0,.21,.09);
    if(cross)p('box',stone,x,y+.10+.45*s,z,.66*s,.13*s,.16*s,0,.21,.09);
    else p('ball',stone,x,y+.06+.53*s,z,.22*s,.19*s,.076*s);
  }
  function destructible(map,kind,lighting){
    var [,stone,light]=themes[map.id],paint=painter(),p=paint.add,beams=[];
    p('fieldstone',0x656056,0,-.22,0,.46,.14,.44,0,.18);
    if(kind==='lamppost')lamp(p,0,0,lighting?1.22:.91,light,lighting?beams:null,lighting?.yaw);
    else if(kind==='pumpkins'){
      pumpkin(p,-.16,-.19,.11,.46);pumpkin(p,.18,-.20,-.13,.57);pumpkin(p,.20,-.20,.19,.28);
    }else if(kind==='graves'){
      grave(p,-.18,.13,.62,0x697b7e,false);grave(p,.14,-.12,.93,0x77878d,true);
    }else if(kind==='crate'){
      p('plank',0x9b6845,0,.075,0,.69,.53,.64);
      p('box',0x30353e,0,.07,.326,.65,.085,.025,0,0,.59);
      p('box',light,0,.115,.34,.10,.10,.042,0,0,0,true);
    }else if(kind==='altar'){
      p('brick',0x7c728e,0,-.02,0,.52,.34,.54);
      p('box',stone,0,.17,0,.62,.11,.61);
      p('roof',light,0,.33,0,.24,.30,.24,0,Math.PI/4,0,true);
    }else if(kind==='tree'){
      tree(p,0,0,1.3,true,0xb2a183);
    }else if(kind==='rocks'){
      p('fieldstone',stone,-.08,-.08,.04,.57,.40,.52,0,.34);
      p('fieldstone',0x858d77,.22,-.13,-.14,.28,.22,.29,0,-.33);
    }else if(kind==='bush'){
      for(var i=0;i<5;i++){
        var a=i*Math.PI*.4;
        p('fieldstone',i%2?0x476854:0x728a53,Math.cos(a)*.19,-.095,Math.sin(a)*.19,.35,.36,.33,0,a);
      }
    }else if(kind==='scarecrow'){
      p('plank',0x76604a,0,.25,0,.09,.91,.09);
      p('plank',0xa18b55,0,.43,0,.76,.09,.12,0,0,.15);
      p('box',0x723e46,0,.33,0,.32,.32,.18);
      pumpkin(p,0,.52,0,.34);
      p('box',0x594362,0,.67,0,.40,.06,.36,0,0,-.11);
    }else{
      p('crypt-small',0xb9a69a,0,-.22,0,.66,.87,.66);
      p('roof',0x79535d,0,.68,0,.72,.35,.72,0,Math.PI/4);
    }
    var group=paint.finish();
    if(lighting)lampEffects(group,beams,lighting.texture);
    return group;
  }
  function bat(p,x,y,z,s){
    [-1,1].forEach(function(k){
      p('roof',0x100f1a,x+k*s*.38,y,z,s*.77,s*.46,.065,0,0,k*.35,true);
      p('roof',0x100f1a,x+k*s*.66,y+s*.12,z,s*.58,s*.36,.06,0,0,-k*.55,true);
    });
    p('ball',0x100f1a,x,y-s*.03,z,.16*s,.14*s,.085,0,0,0,true);
  }
  function noise(i){
    var n=Math.sin(i*91.73+4.5)*47339.832;
    return n-Math.floor(n);
  }
  function surface(name,positions,colors,indices,color,texture){
    var g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    if(texture){
      var uv=[];
      for(var i=0;i<positions.length;i+=3)uv.push(positions[i],positions[i+2]);
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    }
    g.setIndex(indices);g.computeVertexNormals();
    var mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
      color:color,map:texture||null,vertexColors:true,side:THREE.DoubleSide,roughness:1,envMapIntensity:.15
    }));
    mesh.name=name;mesh.receiveShadow=true;
    return mesh;
  }
  function terrain(map,seed,color,prop){
    var count=64,positions=[0,-.219,0],colors=[.84,.84,.84],indices=[];
    var bands=[.28,.52,.74,.87,1,1.035];
    var xRadius=map.width/2+3.05,zRadius=map.height/2+2.65,xCenter=0,zCenter=0;
    if(map.legacyHeight){
      var xPad=(map.width-1)/2+1.40,zPad=(map.height-1)/2+1.40;
      var west=Math.min(-xPad,prop.x-1.07),east=Math.max(xPad,prop.x+1.07);
      var north=Math.min(-zPad,prop.z-1.07),south=Math.max(zPad,prop.z+1.07);
      xRadius=(east-west)/2;zRadius=(south-north)/2;
      xCenter=(east+west)/2;zCenter=(south+north)/2;
      positions[0]=xCenter;positions[2]=zCenter;
    }
    bands.forEach(function(radius,band){
      for(var i=0;i<count;i++){
        var a=i/count*Math.PI*2,cos=Math.cos(a),sin=Math.sin(a);
        var rim=radius*(1+(map.legacyHeight?.026:.065)*Math.sin(a*5+seed)+
          (map.legacyHeight?.012:.028)*Math.cos(a*11+seed));
        var x=xCenter+Math.sign(cos)*Math.pow(Math.abs(cos),map.legacyHeight?.29:.54)*rim*xRadius;
        var z=zCenter+Math.sign(sin)*Math.pow(Math.abs(sin),map.legacyHeight?.29:.60)*rim*zRadius;
        var y=band===5?-.55:-.22-(band>2?.044*(band-2):0)+(noise(i+band*67+seed)-.5)*.045;
        positions.push(x,y,z);
        var shade=band===5?.37:.73+noise(i+band*31)*.25+Math.sin(a*3+radius)*.08;
        colors.push(shade,shade,shade);
        var here=1+band*count+i,after=1+band*count+(i+1)%count;
        if(!band)indices.push(0,after,here);
        else indices.push(here-count,after-count,here,after-count,after,here);
      }
    });
    return surface('Terrain island',positions,colors,indices,color,
      seed===0||typeof ClassicArt!=='undefined'?PixelArt.material('grass'):null);
  }
  function routeSamples(map,prop,point){
    var centers=map.path.map(point),end=centers.at(-1);
    // Tuck the ribbon under the sill rather than leaving a grass seam at the doorway.
    centers.unshift(prop.clone().lerp(centers[0],-.06));
    centers.push(end.clone().lerp(centers.at(-2),-.25));
    var control=[centers[0]];
    for(var i=1;i<centers.length-1;i++){
      var center=centers[i],before=center.clone().lerp(centers[i-1],.28);
      var after=center.clone().lerp(centers[i+1],.28);
      control.push(...new THREE.QuadraticBezierCurve3(before,center,after).getPoints(5));
    }
    control.push(centers.at(-1));
    var samples=[control[0]];
    for(var j=1;j<control.length;j++){
      var from=control[j-1],to=control[j],steps=Math.max(1,Math.ceil(from.distanceTo(to)/.14));
      for(var step=1;step<=steps;step++)samples.push(from.clone().lerp(to,step/steps));
    }
    return samples;
  }
  function ribbon(name,samples,seed,width,y,color){
    var positions=[],colors=[],indices=[];
    samples.forEach(function(pos,i){
      var tangent=samples[Math.min(i+1,samples.length-1)].clone().sub(samples[Math.max(i-1,0)]).normalize();
      [-1,0,1].forEach(function(side){
        var w=side*width*(.93+.09*Math.sin(i*.39+seed+side)+.06*noise(i+seed));
        positions.push(pos.x-tangent.z*w,y-(side===0?0:.011),pos.z+tangent.x*w);
        var shade=(side===0?.92:.71)+.13*noise(i*3+side+seed);
        colors.push(shade,shade,shade);
      });
      if(i)for(var c=0;c<2;c++){
        var a=(i-1)*3+c;
        indices.push(a,a+1,a+3,a+1,a+4,a+3);
      }
    });
    return surface(name,positions,colors,indices,color,PixelArt.material('dirt'));
  }
  function scrub(p,x,z,id,stone,woodland){
    var r=noise(id),y=-.21;
    p(woodland?'fieldstone':'ball',stone,x,y+.02,z,.15+r*.13,.12+r*.09,.14+r*.13,0,id,.26);
    for(var leaf=-1;leaf<2;leaf++){
      var h=.08+noise(id+leaf+3)*.12;
      p('roof',leaf===0?0x72774b:0x4b684d,x+leaf*.055,y+h*.49,z+.12,.035,h,.032,0,id,leaf*-.32);
    }
  }
  function monsterHouse(kind,stone,light,prop,start){
    var paint=painter(),p=paint.add,isCave=kind==='cave',isManor=kind==='manor',isCastle=kind==='castle';
    var wall=new THREE.Color(stone).lerp(new THREE.Color(0xa7a3ad),.42).getHex();
    var frame=new THREE.Color(wall).lerp(new THREE.Color(0xd3c9af),.38).getHex();
    var lampInk=new THREE.Color(light).lerp(new THREE.Color(0xfff5ca),.25).getHex();
    // Local +Z opens onto the road. The doorway itself is empty; the dark rear wall is recessed.
    p('brick',wall,0,-.13,-.32,1.44,.22,.95);
    p('brick',frame,0,-.08,.17,.96,.105,.30);
    p('box',0x1b1822,0,.33,-.70,1.16,.85,.10);
    if(isCave){
      for(var i=0;i<=8;i++){
        var a=i*Math.PI/8,x=Math.cos(a),y=Math.sin(a);
        p('fieldstone',i%2?frame:wall,x*.64,.12+y*.71,-.14,.30,.27,.51,.13,a,.29);
        p('fieldstone',wall,x*.60,.05+y*.75,-.49,.32,.30,.32,0,a,.21);
      }
      [-1,1].forEach(function(side){
        for(var j=0;j<3;j++){
          p('roof',j===1?lampInk:light,side*(.78+j*.10),.02+j*.05,.04-j*.13,.14,.35-j*.05,.16,.18,j,.23*side,true);
        }
      });
    }else if(isManor){
      [-1,1].forEach(function(side){
        p('plank',0x794838,side*.59,.32,-.33,.23,.76,.82);
        p('plank',0xc18053,side*.51,.32,.08,.12,.77,.13);
        p('plank',0x673e41,side*.38,.87,-.28,.88,.10,.99,0,0,side*-.39);
        p('plank',0x9f614f,side*.30,.931,-.27,.68,.04,.96,0,0,side*-.39);
      });
      p('plank',0xc17b50,0,.74,.08,1.12,.13,.17);
      p('plank',0x57343b,0,1.049,-.27,.09,.10,1.02);
      p('box',lampInk,0,.87,.13,.22,.15,.032,0,0,0,true);
    }else{
      var top=kind==='grave'?.91:1.07;
      [-1,1].forEach(function(side){
        p('brick',wall,side*.64,.38,-.34,.23,.86,.82);
        for(var row=0;row<4;row++)
          p('brick',row%2?frame:wall,side*(row===3?.49:.57),.002+row*.19,.04,.25,.17,.27);
        p('brick',frame,side*.74,-.01,.02,.23,.15,.40);
      });
      p('brick',wall,0,.76,-.36,1.39,.22,.77);
      p('brick',frame,0,.78,.055,1.37,.14,.25);
      p('brick',wall,0,top-.10,-.30,1.48,.13,.94);
      if(kind==='grave'){
        p('brick',frame,0,top,-.22,1.22,.12,.65);
        p('brick',wall,0,top+.13,-.02,.13,.31,.18);
        p('brick',frame,0,top+.19,-.01,.38,.097,.17);
      }else if(isCastle){
        for(var i=0;i<5;i++)p('brick',frame,(i-2)*.30,top+.028,.045,.18,.17,.24);
        p('box',light,0,.77,.19,.12,.12,.022,0,0,Math.PI/4,true);
        for(var j=0;j<4;j++)
          p('box',j%2?light:lampInk,(j%2?1:-1)*(.17+j*.034),.24+j*.12,-.62,.063,.08,.025,0,0,Math.PI/4,true);
      }else{
        for(var k=-1;k<=1;k++)p('brick',wall,k*.42,top-.02,-.43,.45,.10,.62);
        p('plank',0x6c442e,0,.84,.19,.41,.20,.04);
        for(var stripe=-1;stripe<=1;stripe++)
          p('box',lampInk,stripe*.105,.84,.216,.043,.13,.012,0,0,-.55,true);
      }
    }
    [-1,1].forEach(function(side){
      p('box',0x362933,side*.43,.26,-.22,.11,.18,.12);
      p('box',lampInk,side*.43,.31,-.15,.057,.095,.024,0,0,0,true);
      p('box',light,side*.40,-.018,.06,.045,.01,.35,0,0,0,true);
    });
    var house=paint.finish();
    house.name='Monster house';house.userData.theme=kind;
    house.position.copy(prop);
    house.rotation.y=Math.atan2(start.x-prop.x,start.z-prop.z);
    return house;
  }
  var friendlySign;
  function residentBadge(y){
    if(!friendlySign){
      var canvas=document.createElement('canvas');canvas.width=canvas.height=12;
      var ctx=canvas.getContext('2d');
      ctx.fillStyle='#0f2a22';ctx.fillRect(1,2,10,8);ctx.fillRect(2,1,8,10);
      ctx.fillStyle='#c8ffbe';ctx.fillRect(4,3,4,2);ctx.fillRect(3,5,6,2);
      ctx.fillRect(5,7,2,2);ctx.fillRect(8,3,1,2);
      friendlySign=new THREE.CanvasTexture(canvas);friendlySign.magFilter=THREE.NearestFilter;
      friendlySign.minFilter=THREE.NearestFilter;
      friendlySign=new THREE.SpriteMaterial({map:friendlySign,depthWrite:false});
    }
    var marker=new THREE.Sprite(friendlySign);
    marker.name='Friendly resident badge';marker.position.y=y;marker.scale.set(.30,.30,1);
    return marker;
  }
  var residentMaterials=new WeakMap(),residentTint=new THREE.Color(0x7de0af);
  // Bright ground ring that marks a neutral, roaming resident.
  var residentRingGeometry,residentRingMaterial;
  function residentRing(radius){
    residentRingGeometry??=new THREE.RingGeometry(.78,1,28);
    residentRingMaterial??=new THREE.MeshBasicMaterial({color:0x9df5b4,transparent:true,opacity:.8,depthWrite:false,side:THREE.DoubleSide});
    var ring=new THREE.Mesh(residentRingGeometry,residentRingMaterial);
    ring.name='Resident ground ring';ring.rotation.x=-Math.PI/2;ring.position.y=.025;ring.scale.setScalar(radius);
    return ring;
  }
  function tintResident(body){
    body.traverse(mesh=>{
      if(!mesh.isMesh)return;
      var base=mesh.material,friendly=residentMaterials.get(base);
      if(!friendly){
        // A light touch only: residents keep their own colours so they read as characters, not scenery.
        friendly=base.clone();friendly.color.lerp(residentTint,.12);
        friendly.name='Resident palette';residentMaterials.set(base,friendly);
      }
      mesh.material=friendly;
    });
  }
  var groundRay=new THREE.Raycaster(),groundOrigin=new THREE.Vector3(),groundDown=new THREE.Vector3(0,-1,0),groundHits=[];
  function groundAt(scenery,x,z,pad){
    groundRay.set(groundOrigin.set(x,2,z),groundDown);
    groundHits.length=0;
    if(pad)groundRay.intersectObject(pad,false,groundHits);
    return groundRay.intersectObjects(scenery.userData.ground,false,groundHits)[0]?.point.y??-.22;
  }
  var shadowGeometry=new THREE.CircleGeometry(1,20),shadowColors=[];
  for(var i=0;i<shadowGeometry.attributes.position.count;i++)shadowColors.push(1,1,1,i===0?1:0);
  shadowGeometry.setAttribute('color',new THREE.Float32BufferAttribute(shadowColors,4));
  var shadowInks=Array.from({length:12},(_,i)=>new THREE.MeshBasicMaterial({
    color:0x121117,vertexColors:true,transparent:true,opacity:.50-i*.027,depthWrite:false
  }));
  function contactShadow(parent){
    var shadow=new THREE.Mesh(shadowGeometry,shadowInks[0]);
    shadow.name='Ground contact shadow';shadow.rotation.x=-Math.PI/2;
    parent.add(shadow);
    return shadow;
  }
  function placeShadow(shadow,offset,radius,height,scaleX=1,scaleY=scaleX){
    var falloff=1/(1+height*1.35);
    shadow.position.y=(offset+.009)/scaleY;
    shadow.scale.set(radius*falloff/scaleX,radius*.84*falloff/scaleX,1);
    shadow.material=shadowInks[Math.min(11,Math.round(height*25))];
  }
  function sunShadows(light){
    light.castShadow=true;
    light.shadow.mapSize.set(1024,1024);
    Object.assign(light.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.5,far:32});
    light.shadow.normalBias=.018;
    light.shadow.bias=-.00015;
  }
  var towerBounds=new THREE.Box3();
  function seatTower(rig,floor){
    // Use the solid base only; animated flames, wings and thrown parts do not support a tower.
    rig.updateWorldMatrix(true,false);
    towerBounds.setFromObject(rig.children[0]||rig,true);
    rig.position.y+=(floor-towerBounds.min.y)/rig.parent.matrixWorld.elements[5];
  }
  function build(map,prop,point,lighting){
    var id=map.id,compact=!!map.legacyHeight;
    var sideX=map.width/2+(compact?.45:.85),backZ=-map.height/2-(compact?.38:1.48);
    var [kind,stone,light]=themes[id],paint=painter(),p=paint.add;
    var nearHouse=function(x,z){return Math.hypot(x-prop.x,z-prop.z)<1.05;};
    var [land,shoulder,road,plot]=terrainColors[kind];
    if(id===0){land=0x425d52;shoulder=0x624639;road=0xb78355;}
    var samples=routeSamples(map,prop,point),start=point(map.path[0]),beams=[];
    function edgeFree(x,z){
      return !nearHouse(x,z)&&!samples.some(s=>Math.hypot(s.x-x,s.z-z)<.67);
    }
    function roadLamp(x,z,h){
      lamp(p,x,z,lighting?h*1.37:h,light,lighting?beams:null,lighting?lampHeading(samples,x,z):0);
    }
    if(lighting){
      var lights=0;
      for(var i=8;i<samples.length-7&&lights<2;i+=6){
        var near=samples[i],direction=samples[i+1].clone().sub(samples[i-1]).normalize();
        for(var side of [-1,1]){
          var x=near.x-direction.z*side*.79,z=near.z+direction.x*side*.79;
          if(nearHouse(x,z)||beams.some(b=>Math.hypot(b.x-x,b.z-z)<2.6)||
            samples.some(s=>Math.hypot(s.x-x,s.z-z)<.65)||
            map.build.some(cell=>point(cell).distanceTo({x:x,y:0,z:z})<.62)||
            map.structures.some(site=>point(site.cell).distanceTo({x:x,y:0,z:z})<.75))continue;
          roadLamp(x,z,.94);lights++;break;
        }
      }
    }
    samples.forEach(function(pos,i){
      if(i%2!==0)return;
      var tangent=samples[Math.min(samples.length-1,i+1)].clone().sub(samples[Math.max(0,i-1)]).normalize();
      var t=noise(i+id*91),side=t<.5?-1:1,across=side*(.34+t*.10);
      var dx=-tangent.z,dz=tangent.x,x=pos.x+dx*across,z=pos.z+dz*across;
      if(kind==='road'||kind==='manor'){
        if(i%8===0)scrub(p,x+dx*side*.12,z+dz*side*.12,i+id,stone,id===0);
        else p('ball',i%3?shoulder:road,x,-.069,z,.062+t*.08,.046,.088,0,i,.04);
      }else if(i%6===0||i%10===0){
        var offset=(noise(i+3)-.5)*.50;
        p('ball',i%4?road:shoulder,pos.x+dx*offset,-.044,pos.z+dz*offset,.13+t*.10,.032,.062+t*.08,0,i,.02);
        if(i%10===0)p('ball',shoulder,x,-.084,z,.12,.071,.13,0,i,.14);
      }
    });
    for(var scatter=0;scatter<40;scatter++){
      var x0=(noise(scatter+id*43)-.5)*(map.width+(compact?1.5:4.6));
      var z0=(noise(scatter+300+id*31)-.5)*(map.height+(compact?1.5:4));
      if(!edgeFree(x0,z0))continue;
      if(map.build.some(function(cell){var s=point(cell);return Math.hypot(s.x-x0,s.z-z0)<.48;})||
        map.structures.some(function(site){var s=point(site.cell);return Math.hypot(s.x-x0,s.z-z0)<.64;}))continue;
      scrub(p,x0,z0,scatter+id*31,stone,id===0);
    }
    for(var i=0;i<14;i++){
      var x=(i-6.5)*(map.width+3)/13+(noise(i+id)-.5)*.48,z=backZ+(noise(i+31+id)-.5)*.62;
      if(!edgeFree(x,z))continue;
      if(i%3===0&&kind!=='cave')tree(p,x,z-.1,.51+noise(i+id*3)*.47,kind==='manor'||(i+id)%2===0,0x7b8793);
      if(kind==='road'){
        if(i%5===id%5)roadLamp(x,z,.73+noise(i)*.53);
        else if(i%3!==0)p(id===0?'fieldstone':'ball',stone,x,-.21,z,.3+noise(i)*.48,.16+noise(i+3)*.31,.39,0,i,.15);
      }else if(kind==='grave'){
        if(i%4!==2)grave(p,x,z+(noise(i+14)-.5)*.55,.46+noise(i+id)*.64,stone,i%3!==0);
        if(i===9){
          p('pole',stone,x,1.04,z-1.05,.38,2.55,.38);
          p('roof',stone,x,2.49,z-1.05,.44,.42,.44);
          p('ball',light,x,.45,z-.79,.085,.18,.07,0,0,0,true);
        }
      }else if(kind==='manor'){
        if(i%3===1){
          p('crypt-small',0xc9b29b,x,-.22,z,.91,1.45,.88);
          p('roof',0x62464e,x,1.24,z,1.03,.51,1.04,0,Math.PI/4);
        }else pumpkin(p,x,-.31,z+.52,.28+(i%4)*.045);
      }else if(kind==='cave'){
        p('ball',stone,x,.35,z,.57,.71+((i+id)%4)*.21,.55,0,i+.3,.22);
        if(i%3===1)p('roof',light,x,.07,z+.55,.23,.68,.2,.27,i,.23,true);
      }else if(i%3===0){
        tower(p,x,z-.48,1.28+((i+id)%4)*.28,.74,stone,light);
      }else{
        p('box',stone,x,.32,z-.48,1.12,1.11,.44);
        p('box',stone,x,.94,z-.45,.34,.24,.32);
      }
    }
    [-1,1].forEach(function(side){
      for(var j=0;j<8;j++){
        var z=-map.height*.54+j*(map.height+1)/7,x=side*(sideX+noise(j+id+side)*.48);
        if(!edgeFree(x,z))continue;
        if(kind==='grave'&&j%2===0)grave(p,x,z,.6,stone,j%4===0);
        else if(j%3===1)pumpkin(p,x,-.31,z,.42+(j%2)*.16);
        else if(j%3===0)roadLamp(x,z,.74);
        else if((j===2||j===5)&&kind!=='cave')tree(p,x+side*.38,z,.52+noise(j+id)*.27,j===5,0x788a87);
      }
    });
    for(var front=0;front<7;front++){
      var fx=(front-3)*(map.width+(compact?.9:2))/6;
      var fz=map.height/2+(compact?.45:1.35)+Math.sin(front*9+id)*.23;
      if(!edgeFree(fx,fz))continue;
      if(kind==='grave')grave(p,fx,fz,.44+(front%3)*.08,stone,front%2===0);
      else if(kind==='cave')p('ball',stone,fx,-.22,fz,.39,.33,.44,0,front,.28);
      else if(front%2===0)pumpkin(p,fx,-.32,fz,.38+(front%3)*.06);
      else roadLamp(fx,fz,.52);
    }
    var island=terrain(map,id,land,prop),landmarks=[];
    if(compact){
      island.geometry.computeBoundingBox();
      var rim=island.geometry.boundingBox,probe=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
      var origin=new THREE.Vector3();
      // Fill the remaining apron with batches of low props, not with more empty plots.
      for(var z=Math.ceil(rim.min.z);z<=rim.max.z;z++)for(var x=Math.ceil(rim.min.x);x<=rim.max.x;x++){
        if((Math.abs(x)<map.width/2&&Math.abs(z)<map.height/2)||!edgeFree(x,z))continue;
        probe.set(origin.set(x,1,z),down);
        var turf=probe.intersectObject(island,false)[0]?.point.y;
        if(turf==null)continue;
        landmarks.push({x,z});
        var seed=(x+20)*41+(z+20)*31+id;
        if(kind==='grave')grave(p,x,z,.34+noise(seed)*.18,stone,seed%2===0,turf);
        else if(kind==='cave')p('fieldstone',stone,x,turf+.07,z,.54,.20,.39,0,seed,.25);
        else pumpkin(p,x,turf,z,.19+noise(seed)*.13);
        for(var leaf=0;leaf<4;leaf++){
          var a=leaf*Math.PI/2,h=.13+noise(seed+leaf)*.17;
          p('roof',leaf%2?0x74794b:0x4e6548,x+.28*Math.sin(a),turf+h/2,z+.28*Math.cos(a),.052,h,.046,0,a,.31);
        }
      }
    }
    var group=paint.finish();
    var ground=[island,ribbon('Road verge',samples,id,.66,-.091,shoulder),
      ribbon('Battle path',samples,id,.52,-.038,road)];
    group.add(...ground,monsterHouse(kind,stone,light,prop,start));
    if(lighting)lampEffects(group,beams,lighting,ground);
    group.userData.plot=plot;group.userData.landmarks=landmarks;group.userData.ground=ground;
    return group;
  }
  function dispose(group){
    group.removeFromParent();
    group.traverse(function(mesh){
      if(mesh.isInstancedMesh)mesh.dispose();
      else if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}
    });
  }
  function home(renderer,mount){
    var scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.1,70),paint=painter(),p=paint.add;
    scene.background=new THREE.Color(0x181923);scene.fog=new THREE.Fog(0x221e2a,19,40);
    scene.add(new THREE.HemisphereLight(0xf5cca6,0x718199,1.55));
    var cold=new THREE.DirectionalLight(0x94adce,.65);cold.position.set(4,5,-6);scene.add(cold);
    var ground=new THREE.Mesh(new THREE.PlaneGeometry(55,36),new THREE.MeshStandardMaterial({
      color:0x30453e,map:PixelArt.material('grass').clone(),roughness:1
    }));
    ground.material.map.repeat.set(55,36);ground.material.map.needsUpdate=true;
    ground.rotation.x=-Math.PI/2;ground.position.y=-.21;scene.add(ground);
    for(var i=0;i<22;i++){
      var x=i*1.9-20,z=-8-Math.sin(i*1.91)*2.4;
      p('ball',0x282431,x,-.3,z-4.4,4.2,2.6+(i%3),4,0,i,.16);
      tree(p,x,z,1.35+(i%4)*.3,i%3===0,i%2?0x868e9b:0x6a798c);
    }
    p('brick',0x4f4355,5,1.0,-6.3,5.65,2.9,2.1);
    for(var merlon=0;merlon<7;merlon++)p('brick',0x554454,2.43+merlon*.85,2.55,-5.32,.41,.35,.36);
    p('brick',0x7b5d5d,5.14,.61,-5.12,1.35,2.03,.36);
    p('box',0x241d2b,5.14,.53,-4.91,.87,1.66,.14);
    p('roof',0x241d2b,5.14,1.52,-4.91,.95,.44,.18,0,0,0);
    p('box',0xe39152,5.14,.23,-4.82,.055,.90,.08,0,0,0,true);
    [2.3,4.15,6.2,8.03].forEach(function(x,i){
      tower(p,x,-5.9,2.65+[.38,1.64,.77,.16][i],1.23,0x3c2933,0xf3a565);
    });
    for(var j=0;j<14;j++){
      var xj=j*1.25-8.2,zj=2.6+Math.sin(j*4)*1.1;
      if(j%3!==0)pumpkin(p,xj,-.22,zj,.54+(j%5)*.14);
      else grave(p,xj,zj-1.28,.99,0x544250,true);
      p('pole',0x47323a,xj,.12,4.15,.16,.70,.16);
      if(j<13)p('box',0x47323a,xj+.62,.18,4.15,1.24,.074,.074);
    }
    [[-4,5.5,-8,.9],[-2.9,6.0,-9,.66],[-5.5,5.04,-6,.52],[.65,6.95,-10,1.10]].forEach(function(b){bat(p,...b);});
    lamp(p,-6.2,1.5,2.6,0xffb26a);lamp(p,7.45,.7,2.12,0xffb26a);
    for(var k=0;k<65;k++){
      var size=.014+(k%5)*.006;
      p('ball',k%4?0x888097:0xe3b88d,Math.sin(k*828)*25,1.7+(k%18)*.72,-22,size,size,size,0,0,0,true);
    }
    scene.add(paint.finish());
    var moon=new THREE.Sprite(new THREE.SpriteMaterial({map:PixelArt.texture(PixelArt.moon(),false),fog:false,toneMapped:false}));
    moon.position.set(5.0,6.95,-14);moon.scale.set(8.3,8.3,1);scene.add(moon);
    function draw(){
      if(!mount.clientWidth||!mount.clientHeight)return;
      var ratio=mount.clientWidth/mount.clientHeight;
      camera.aspect=ratio;
      camera.position.set(ratio<1.43?3.7:.4,3.55,13.25);
      camera.lookAt(ratio<1.43?3.65:0,2.8,-3);
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth,mount.clientHeight,false);
      renderer.render(scene,camera);
    }
    return draw;
  }
  return {build:build,destructible:destructible,lampHeading:lampHeading,character:character,residentBadge:residentBadge,residentRing:residentRing,
    tintResident:tintResident,groundAt:groundAt,contactShadow:contactShadow,placeShadow:placeShadow,sunShadows:sunShadows,seatTower:seatTower,
    atlasReady:atlasReady,dispose:dispose,home:home};
})();
