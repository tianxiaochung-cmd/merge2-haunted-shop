/* Shared pixel-textured bodies and articulated parts. */
THREE.ColorManagement.legacyMode=false;
var ShopVisuals=(function(){
  var models=[],pixelMaterials=[];
  var material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.1,envMapIntensity:.22});
  var emberMaterial=new THREE.MeshBasicMaterial({vertexColors:true});
  var litMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,
    emissive:0xffae54,emissiveIntensity:.42,envMapIntensity:.06});
  function Batch(){this.p=[];this.n=[];this.c=[];this.uv=[];}
  Batch.prototype.add=function(geo,color,x,y,z,sx,sy,sz,rx,ry,rz){
    if(geo.index){var indexed=geo;geo=geo.toNonIndexed();indexed.dispose();}
    var pose=new THREE.Object3D();
    pose.position.set(x,y,z);pose.scale.set(sx??1,sy??1,sz??1);
    pose.rotation.set(rx||0,ry||0,rz||0);pose.updateMatrix();
    geo.applyMatrix4(pose.matrix);
    var p=geo.attributes.position.array,n=geo.attributes.normal.array,tint=new THREE.Color(color);
    for(var i=0;i<p.length;i+=3){
      this.p.push(p[i],p[i+1],p[i+2]);this.n.push(n[i],n[i+1],n[i+2]);this.c.push(tint.r,tint.g,tint.b);
      var top=Math.abs(n[i+1])>.7,side=Math.abs(n[i])>Math.abs(n[i+2]);
      this.uv.push((side&&!top?p[i+2]:p[i])+.5,top?p[i+2]+.5:p[i+1]);
    }
    geo.dispose();
  };
  Batch.prototype.mesh=function(mat){
    var g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.computeBoundingSphere();
    return new THREE.Mesh(g,mat||material);
  };
  function ball(b,k,x,y,z,w,h,d,rx,ry,rz){b.add(new THREE.SphereGeometry(1,12,8),k,x,y,z,w,h,d,rx,ry,rz);}
  function tube(b,k,x,y,z,top,bottom,h,n,rx,ry,rz){b.add(new THREE.CylinderGeometry(top,bottom,h,n||12),k,x,y,z,1,1,1,rx,ry,rz);}
  function box(b,k,x,y,z,w,h,d,rx,ry,rz){b.add(new THREE.BoxGeometry(w,h,d),k,x,y,z,1,1,1,rx,ry,rz);}
  function loop(b,k,x,y,z,r,w,rx,ry,sx,sy){b.add(new THREE.TorusGeometry(r,w,6,20),k,x,y,z,sx,sy,1,rx,ry);}
  function relief(b,k,shape,x,y,z,depth,scale,rx,ry){
    b.add(new THREE.ExtrudeGeometry(shape,{depth:depth,curveSegments:5,bevelEnabled:true,
      bevelSize:.013,bevelThickness:.013,bevelSegments:1,steps:1}),k,x,y,z,scale,scale,scale,rx,ry);
  }
  function triangle(a,h){
    var s=new THREE.Shape();s.moveTo(-a,-h/2);s.lineTo(a,-h/2);s.lineTo(0,h/2);s.closePath();return s;
  }
  function batWing(side){
    var s=new THREE.Shape();
    s.moveTo(0,-.07);s.lineTo(side*.07,.045);s.lineTo(side*.21,.11);s.lineTo(side*.34,.18);
    s.lineTo(side*.30,-.01);s.quadraticCurveTo(side*.24,.02,side*.21,-.085);
    s.quadraticCurveTo(side*.15,-.045,side*.105,-.14);s.quadraticCurveTo(side*.062,-.087,0,-.07);
    s.closePath();return s;
  }
  function ghost(){
    var s=new THREE.Shape();
    s.moveTo(-.27,-.26);s.lineTo(-.25,.01);s.quadraticCurveTo(-.24,.32,0,.32);
    s.quadraticCurveTo(.25,.32,.25,.03);s.lineTo(.27,-.23);
    s.quadraticCurveTo(.20,-.31,.13,-.24);s.quadraticCurveTo(.06,-.17,0,-.26);
    s.quadraticCurveTo(-.06,-.34,-.13,-.25);s.quadraticCurveTo(-.21,-.19,-.27,-.26);
    s.closePath();return s;
  }
  function pumpkin(b,gold,x,y,z,s,glow){
    var hues=gold?[0xffce29,0xf2a00b,0xffb913]:[0xf07819,0xdc4d12,0xff8a1b];
    ball(b,hues[0],x,y+.22*s,z,.315*s,.22*s,.303*s);
    for(var i=0;i<8;i++){
      var a=i*Math.PI/4;
      ball(b,hues[i%3],x+Math.sin(a)*.122*s,y+.218*s,z+Math.cos(a)*.121*s,.224*s,.214*s,.226*s,0,a);
    }
    tube(b,gold?0x927033:0x617947,x+.027*s,y+.446*s,z,.045*s,.072*s,.15*s,7,0,0,-.37);
    if(gold){
      ball(b,0xffdf67,x-.19*s,y+.35*s,z+.16*s,.064*s,.033*s,.039*s,0,0,.24);
      ball(b,0xffdf67,x+.23*s,y+.316*s,z-.13*s,.045*s,.027*s,.034*s);
    }
    var eyes=gold?0x4f2314:0x4d231a;
    for(var d=-1;d<=1;d+=2)
      relief(b,eyes,triangle(.055,.079),x+d*.117*s,y+.302*s,z+.287*s,.011,s,-.57,d*.32);
    ball(b,eyes,x,y+.167*s,z+.332*s,.166*s,.043*s,.021*s,-.26);
    if(glow){
      for(var d=-1;d<=1;d+=2)
        relief(glow,0xffc567,triangle(.039,.055),x+d*.117*s,y+.301*s,z+.306*s,.007,s,-.57,d*.32);
      var grin=new THREE.Shape();
      grin.moveTo(-.145,0);grin.lineTo(-.085,-.025);grin.lineTo(.007,-.033);
      grin.lineTo(.069,-.021);grin.lineTo(.141,.005);grin.lineTo(.111,.021);
      grin.lineTo(.061,.007);grin.lineTo(.061,-.009);grin.lineTo(.022,-.010);grin.lineTo(.022,.01);
      grin.lineTo(-.073,.008);grin.lineTo(-.12,.02);grin.closePath();
      relief(glow,0xffb746,grin,x,y+.169*s,z+.352*s,.006,s,-.22);
    }else box(b,hues[0],x+.045*s,y+.198*s,z+.349*s,.033*s,.036*s,.011*s,-.2);
  }
  function build(tier){
    var b=new Batch(),parts=[],i,a,x,z,p;
    function part(name,x,y,z,lit){
      var batch=new Batch();
      parts.push({name:name,batch:batch,x:x,y:y,z:z,lit:lit});
      return batch;
    }
    if(tier===1){
      tube(b,0x915c47,0,.035,0,.21,.224,.07,14);
      tube(b,0xfdd499,0,.227,0,.143,.16,.35,16);
      ball(b,0xffe8aa,0,.396,0,.155,.028,.148);
      for(i=0;i<5;i++){
        a=i*1.31;
        ball(b,0xffdf9c,Math.sin(a)*.144,.345,Math.cos(a)*.142,.029,.044+i%3*.025,.032);
      }
      tube(b,0x462923,0,.438,0,.012,.015,.061,6);
      p=part('flame',0,.456,0,true);
      ball(p,0xff7d22,.012,.551,0,.071,.123,.06,0,0,-.19);
      ball(p,0xffe385,.006,.532,.034,.039,.067,.037,0,0,-.19);
    }else if(tier===2||tier===8){
      pumpkin(b,tier===8,0,0,0,tier===8?1.14:1.04,part('face',0,.244,.33,true));
      if(tier===8){
        p=part('crown',0,.61,0,true);
        loop(p,0xea932c,0,.616,0,.169,.021,Math.PI/2,0,1,1);
        for(i=0;i<6;i++){
          a=i*Math.PI/3;
          box(p,i%2?0xffbe51:0xffdf83,Math.sin(a)*.173,.647,Math.cos(a)*.173,.046,.067,.039,0,a,Math.PI/4);
        }
      }
    }else if(tier===3){
      for(i=-1;i<=1;i+=2){
        x=i*.083;p=part(i<0?'left':'right',x,.27,0);
        relief(p,0x382344,batWing(i),x,.27,-.042,.079,1);
        relief(p,0x9e568e,batWing(i),x,.27,.041,.012,.85);
        relief(b,0x7b4e90,triangle(.053,.158),i*.065,.396,.045,.046,1,0,0);
        ball(b,0xffc2b8,i*.044,.365,.124,.024,.021,.016);
      }
      ball(b,0x6d3e82,0,.285,.013,.115,.12,.115);
      loop(b,0xcc7f9c,0,.249,.022,.084,.018,Math.PI/2,0,1,1);
      box(b,0xffded2,0,.325,.13,.033,.021,.014);
    }else if(tier===4){
      relief(b,0xb36e44,ghost(),0,.30,-.072,.15,.92);
      relief(b,0xffebcc,ghost(),0,.306,.064,.037,.83);
      p=part('eyes',0,.386,.105);
      for(i=-1;i<=1;i+=2)ball(p,0x4a303f,i*.077,.386,.103,.031,.043,.017);
      p=part('mouth',0,.286,.104);
      ball(p,0x4a303f,0,.286,.102,.036,.02,.024);
      for(i=-1;i<=1;i+=2)box(b,0xec968e,i*.141,.321,.101,.05,.024,.014);
    }else if(tier===5){
      ball(b,0x335642,0,.234,0,.251,.221,.217);
      ball(b,0x77c461,0,.228,.059,.227,.163,.183,-.18);
      tube(b,0x365e4b,0,.45,0,.085,.129,.175);
      tube(b,0x79b395,0,.528,0,.104,.104,.052);
      tube(part('cork',0,.532,0),0xbd8149,0,.578,0,.072,.059,.088,9);
      var tag=new THREE.Shape();tag.moveTo(0,.11);tag.lineTo(.125,0);tag.lineTo(0,-.11);tag.lineTo(-.125,0);tag.closePath();
      relief(b,0xefe09c,tag,0,.268,.206,.018,.74,-.38);
      ball(b,0x488958,0,.269,.235,.023,.036,.017,-.45);
      p=part('bubbles',0,.27,.19);
      box(p,0xd7f98c,-.108,.318,.193,.054,.045,.016,0,0,.28);
      ball(p,0xc3ed79,.109,.222,.207,.025,.026,.018);
      box(p,0xafeb89,.125,.292,.188,.025,.024,.017);
    }else if(tier===6){
      tube(b,0x663b35,0,.045,0,.255,.279,.09,8);
      p=part('wick',0,.103,0,true);
      tube(p,0xd4822e,0,.246,0,.147,.166,.28,8);
      ball(p,0xffdf7c,0,.27,.064,.106,.133,.091);
      for(i=0;i<8;i++){
        a=i*Math.PI/4;x=Math.cos(a)*.202;z=Math.sin(a)*.202;
        box(b,0x793e3a,x,.247,z,.034,.35,.034,0,-a);
      }
      tube(b,0x9d5143,0,.442,0,.132,.278,.113,8);
      tube(b,0x553b38,0,.509,0,.083,.13,.056,8);
      loop(part('handle',0,.514,0),0xda9561,0,.585,0,.092,.018,0,0,1,1);
    }else{
      tube(b,0x926356,0,.034,0,.325,.34,.065,16);
      tube(b,0x663950,0,.14,0,.279,.298,.19,16);
      tube(b,0xfb9b91,0,.209,0,.281,.288,.08,16);
      for(i=0;i<8;i++){
        a=i*Math.PI/4;
        ball(b,0xf9a295,Math.sin(a)*.27,.188,Math.cos(a)*.27,.04,.069,.043);
      }
      p=part('skull',0,.255,0);
      ball(p,0xffe6cf,0,.444,.008,.198,.156,.158,-.21);
      box(p,0xffe6cf,0,.355,.075,.221,.067,.157,-.2);
      for(i=-1;i<=1;i+=2)ball(p,0x432b33,i*.077,.461,.139,.046,.057,.031,-.32);
      relief(p,0x432b33,triangle(.024,.045),0,.397,.165,.006,.68,-.42);
      p=part('jaw',0,.353,.031);
      box(p,0xebc8ae,0,.298,.072,.222,.052,.168,-.15);
      for(i=-2;i<=2;i++)box(p,0xffe6cf,i*.039,.326,.138,.027,.033,.035,-.15);
    }
    return {body:b.mesh().geometry,parts:parts.map(function(p){
      p.geometry=p.batch.mesh().geometry.translate(-p.x,-p.y,-p.z);delete p.batch;
      return p;
    })};
  }
  function item(tier){
    if(!pixelMaterials[tier]){
      var surface=material.clone();
      surface.map=PixelArt.material(['','wax','rind','sugar','sugar','glass','metal','sugar','metal'][tier]);
      surface.roughness=tier===5?.66:.88;surface.metalness=tier===8?.12:0;surface.envMapIntensity=.12;
      pixelMaterials[tier]=surface;
    }
    var model=models[tier]||(models[tier]=build(tier)),rig=new THREE.Group(),parts={};
    var body=new THREE.Mesh(model.body,pixelMaterials[tier]);
    body.castShadow=true;rig.add(body);
    model.parts.forEach(function(def){
      var mesh=new THREE.Mesh(def.geometry,def.lit?litMaterial:body.material);
      mesh.position.set(def.x,def.y,def.z);
      parts[def.name]=mesh;
      if(def.name==='jaw'){mesh.position.sub(parts.skull.position);parts.skull.add(mesh);}
      else rig.add(mesh);
      mesh.userData.rest=mesh.position.clone();
    });
    rig.userData.parts=parts;
    rig.traverse(function(node){if(node.isMesh)node.userData.baseMaterial=node.material;});
    return rig;
  }
  function skin(rig,paint){
    rig.traverse(function(node){if(node.isMesh)node.material=paint(node.userData.baseMaterial);});
  }
  var strikeLength=[0,.26,.36,.38,.41,.43,.46,.52,.58];
  // Four Spooky Bits fly/float poses translated to wing angles and cookie lift.
  var wingFrames=[.68,.21,-.37,.18],floatFrames=[.045,.013,.039,.018];
  function keyframe(poses,t){
    var i=Math.floor(t),a=poses[i%4],b=poses[(i+1)%4];
    return a+(b-a)*(t-i);
  }
  function strike(rig,at,dx,dz){
    rig.userData.strikeAt=at;
    rig.userData.aim=Math.atan2(dx,dz);
  }
  function pose(rig,tier,t,now,motion){
    var data=rig.userData,p=data.parts;
    if(!motion&&data.resting)return;
    data.resting=!motion;
    var phase=motion?(now-(data.strikeAt??-Infinity))/strikeLength[tier]:1;
    var active=phase>=0&&phase<1;
    var power=active?Math.sin(Math.PI*phase):0;
    var recoil=active&&phase<.42?Math.sin(Math.PI*phase/.42):0;
    var drift=motion?Math.sin(t*3.4):0,flutter=motion?Math.sin(t*12):0;
    var yaw=power?(data.aim||0):0;
    rig.position.set(0,0,0);rig.rotation.set(0,0,0);rig.scale.setScalar(1);
    for(var key in p){
      p[key].position.copy(p[key].userData.rest);
      p[key].rotation.set(0,0,0);p[key].scale.setScalar(1);
    }
    if(!motion)return;
    switch(tier){
    case 1:
      rig.scale.y=1+.035*drift;
      p.flame.rotation.x=.19*flutter+.75*recoil;p.flame.rotation.y=yaw*power;
      p.flame.scale.set(1+.08*flutter,1+.15*flutter-.45*recoil+.43*power,1);
      break;
    case 2:
      rig.position.y=.044*drift*drift+.075*power;
      rig.rotation.z=.10*drift-.12*recoil;rig.rotation.y=yaw*power;
      rig.scale.set(1+.13*recoil,1-.19*recoil,1+.13*recoil);
      p.face.scale.set(1+.10*drift,1+.09*drift+.35*power,1);
      break;
    case 3:
      rig.position.y=.08+.04*drift-.062*power;rig.rotation.y=yaw*power;
      rig.rotation.x=.18*power;
      var flap=keyframe(wingFrames,t*10)*(1-power)-.51*power;
      p.left.rotation.set(0,-.67*power,-flap);
      p.right.rotation.set(0,.67*power,flap);
      break;
    case 4:
      rig.position.y=keyframe(floatFrames,t*6)+.048*drift*drift;rig.rotation.y=yaw*power;
      rig.rotation.z=-.09*drift;rig.rotation.x=.48*power;
      rig.scale.y=1+.19*power;
      p.eyes.scale.y=t%3.1>2.95?.11:1;
      p.mouth.scale.set(1+.28*power,1+1.85*power,1);
      break;
    case 5:
      rig.rotation.z=.12*drift;rig.rotation.y=yaw*power;rig.rotation.x=.71*power;
      p.cork.position.y+=.14*power;p.cork.rotation.z=.52*power;
      p.bubbles.position.y+=.034*flutter+.034*power;p.bubbles.scale.setScalar(1+.13*drift+.22*power);
      break;
    case 6:
      rig.position.y=.048+.042*drift;rig.rotation.z=.09*drift;rig.rotation.y=yaw*power;
      p.handle.rotation.x=.45*drift-.55*power;
      p.wick.position.z+=.12*power;p.wick.scale.set(1+.05*flutter,1+.12*flutter,1+.75*power);
      break;
    case 7:
      p.skull.rotation.z=.11*drift;p.skull.rotation.y=yaw*power;
      p.skull.position.z+=.28*power;
      p.jaw.rotation.x=.09+.08*flutter+.78*power;
      break;
    case 8:
      rig.position.y=.09+.04*drift+.09*power;rig.rotation.y=yaw*power;
      p.face.scale.y=1+.13*drift+.28*power;
      p.crown.position.y+=.05*drift+.28*power;p.crown.rotation.y=t*1.9;
      p.crown.scale.setScalar(1+.06*drift+.70*power);
      break;
    }
    var lunge=tier===3?.25:tier===4?.17:tier===2?.14:tier===6?.06:0;
    if(lunge&&power){
      rig.position.x=Math.sin(yaw)*power*lunge;
      rig.position.z=Math.cos(yaw)*power*lunge;
    }
  }
  function setDressing(scene,map){
    var stone=new Batch(),rust=new Batch(),glow=new Batch(),cross=new THREE.Shape();
    cross.moveTo(-.22,0);cross.lineTo(-.22,.37);cross.quadraticCurveTo(-.22,.60,0,.62);
    cross.quadraticCurveTo(.22,.60,.22,.37);cross.lineTo(.22,0);cross.closePath();
    box(stone,0x29282c,0,-.16,0,6.36,.22,6.36);
    for(var side=0;side<4;side++){
      var a=side*Math.PI/2,dx=Math.sin(a),dz=Math.cos(a);
      box(rust,0x84534b,dx*3.11,-.042,dz*3.11,6.23,.121,.14,0,a);
      box(rust,0xdda37a,dx*3.17,.021,dz*3.17,6.4,.025,.037,0,a);
    }
    [[-3.25,2.86,.91],[3.25,-2.76,.81],[-3.41,-3.11,.63],[3.38,2.25,.59]].forEach(function(p){
      pumpkin(rust,false,p[0],-.22,p[1],p[2]);
      ball(glow,0xffa32c,p[0],-.072+p[2]*.04,p[1]+p[2]*.342,p[2]*.116,p[2]*.024,.015,-.28);
      for(var d=-1;d<=1;d+=2)
        relief(glow,0xffa32c,triangle(.043,.064),p[0]+d*.117*p[2],-.22+.302*p[2],p[1]+.30*p[2],.008,p[2],-.57,d*.32);
    });
    [[-2.51,-3.32,1],[-1.78,-3.54,.74],[2.46,-3.44,.88],[3.54,-1.88,.79]].forEach(function(p){
      var x=p[0],z=p[1],s=p[2];
      box(stone,0x4e4c57,x,-.181,z,.55*s,.08,.32*s);
      relief(stone,0x676270,cross,x,-.18,z,.17,s,0,-.09);
      relief(stone,0x817981,cross,x,-.14,z+.173*s,.019,s*.82,0,-.09);
      box(stone,0x39353c,x,.16*s,z+.20*s,.042*s,.193*s,.019,0,-.09);
      box(stone,0x39353c,x,.208*s,z+.20*s,.142*s,.038*s,.02,0,-.09);
    });
    [[-3.12,-2.61],[2.47,-3.22],[2.87,2.9]].forEach(function(p,i){
      var x=p[0],z=p[1];
      tube(rust,0x5d4a48,x,-.17,z,.10,.16,.09,8);
      ball(glow,0x66b4ac,x,.02,z,.066,.16,.061,0,0,.31*(i-1));
      ball(glow,0xc0e9b5,x,.02,z+.036,.036,.079,.036,0,0,.2*(i-1));
    });
    var web=[];
    function thread(x1,z1,x2,z2){web.push(x1,.03,z1,x2,.03,z2);}
    [[-3.12,-3.12,1,1],[3.12,3.12,-1,-1]].forEach(function(p){
      var spokes=[];
      for(var i=0;i<=4;i++){
        var a=i*Math.PI/8,point=[Math.cos(a)*p[2],Math.sin(a)*p[3]];
        spokes.push(point);thread(p[0],p[1],p[0]+point[0]*.67,p[1]+point[1]*.67);
      }
      for(var r=.19;r<.65;r+=.14)for(var j=0;j<4;j++){
        thread(p[0]+spokes[j][0]*r,p[1]+spokes[j][1]*r,p[0]+spokes[j+1][0]*r,p[1]+spokes[j+1][1]*r);
      }
    });
    var g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(web,3));
    var wire=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xdab8ac,transparent:true,opacity:.58}));
    var frame=stone.mesh();frame.receiveShadow=true;
    scene.add(frame,rust.mesh(),glow.mesh(emberMaterial),wire);

    var points=new Float32Array(22*3);
    var embers=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({
      color:0xffb169,map:map,size:.09,transparent:true,opacity:.67,depthWrite:false,blending:THREE.AdditiveBlending}));
    embers.geometry.setAttribute('position',new THREE.BufferAttribute(points,3));
    embers.frustumCulled=false;scene.add(embers);
    return function(t){
      for(var i=0;i<points.length/3;i++){
        var p=(i*.173+t*.105)%1,a=i*2.399+t*.12,r=3.45+(i%4)*.46;
        points[i*3]=Math.cos(a)*r;points[i*3+1]=-.2+(1-p)*1.55;points[i*3+2]=Math.sin(a)*r;
      }
      embers.geometry.attributes.position.needsUpdate=true;
    };
  }
  return {item:item,skin:skin,pose:pose,strike:strike,setDressing:setDressing};
})();
