/* Low-poly props: one shared geometry per item tier, one draw per item. */
THREE.ColorManagement.legacyMode=false;
var ShopVisuals=(function(){
  var models=[];
  var material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.1,envMapIntensity:.22});
  var emberMaterial=new THREE.MeshBasicMaterial({vertexColors:true});
  function Batch(){this.p=[];this.n=[];this.c=[];}
  Batch.prototype.add=function(geo,color,x,y,z,sx,sy,sz,rx,ry,rz){
    if(geo.index){var indexed=geo;geo=geo.toNonIndexed();indexed.dispose();}
    var pose=new THREE.Object3D();
    pose.position.set(x,y,z);pose.scale.set(sx??1,sy??1,sz??1);
    pose.rotation.set(rx||0,ry||0,rz||0);pose.updateMatrix();
    geo.applyMatrix4(pose.matrix);
    var p=geo.attributes.position.array,n=geo.attributes.normal.array,tint=new THREE.Color(color);
    for(var i=0;i<p.length;i+=3){
      this.p.push(p[i],p[i+1],p[i+2]);this.n.push(n[i],n[i+1],n[i+2]);this.c.push(tint.r,tint.g,tint.b);
    }
    geo.dispose();
  };
  Batch.prototype.mesh=function(mat){
    var g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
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
  function bat(){
    var s=new THREE.Shape();
    s.moveTo(0,-.15);s.quadraticCurveTo(-.13,-.10,-.16,-.15);s.quadraticCurveTo(-.19,-.03,-.28,-.07);
    s.quadraticCurveTo(-.30,.04,-.39,.03);s.lineTo(-.43,.24);s.quadraticCurveTo(-.29,.19,-.075,.06);
    s.lineTo(-.07,.16);s.lineTo(-.026,.116);s.lineTo(.026,.116);s.lineTo(.07,.16);s.lineTo(.075,.06);
    s.quadraticCurveTo(.29,.19,.43,.24);s.lineTo(.39,.03);s.quadraticCurveTo(.30,.04,.28,-.07);
    s.quadraticCurveTo(.19,-.03,.16,-.15);s.quadraticCurveTo(.13,-.10,0,-.15);s.closePath();return s;
  }
  function ghost(){
    var s=new THREE.Shape();
    s.moveTo(-.27,-.26);s.lineTo(-.25,.01);s.quadraticCurveTo(-.24,.32,0,.32);
    s.quadraticCurveTo(.25,.32,.25,.03);s.lineTo(.27,-.23);
    s.quadraticCurveTo(.20,-.31,.13,-.24);s.quadraticCurveTo(.06,-.17,0,-.26);
    s.quadraticCurveTo(-.06,-.34,-.13,-.25);s.quadraticCurveTo(-.21,-.19,-.27,-.26);
    s.closePath();return s;
  }
  function pumpkin(b,gold,x,y,z,s){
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
    box(b,hues[0],x+.045*s,y+.198*s,z+.349*s,.033*s,.036*s,.011*s,-.2);
  }
  function build(tier){
    var b=new Batch(),i,a,x,z;
    if(tier===1){
      tube(b,0x915c47,0,.035,0,.21,.224,.07,14);
      tube(b,0xfdd499,0,.227,0,.143,.16,.35,16);
      ball(b,0xffe8aa,0,.396,0,.155,.028,.148);
      for(i=0;i<5;i++){
        a=i*1.31;
        ball(b,0xffdf9c,Math.sin(a)*.144,.345,Math.cos(a)*.142,.029,.044+i%3*.025,.032);
      }
      tube(b,0x462923,0,.438,0,.012,.015,.061,6);
      ball(b,0xff7d22,.012,.53,0,.063,.112,.055,0,0,-.19);
      ball(b,0xffe385,.006,.503,.026,.036,.054,.032,0,0,-.19);
    }else if(tier===2||tier===8){
      pumpkin(b,tier===8,0,0,0,tier===8?1.14:1.04);
    }else if(tier===3){
      relief(b,0x3e234e,bat(),0,.15,.057,.14,.91,-Math.PI/2+.21);
      relief(b,0x9955ad,bat(),0,.251,.025,.025,.81,-Math.PI/2+.21);
      ball(b,0x68316f,0,.252,.059,.105,.108,.144);
      ball(b,0xf3aebc,-.035,.334,.144,.021,.017,.024);
      ball(b,0xf3aebc,.035,.334,.144,.021,.017,.024);
      box(b,0xde82a7,0,.349,-.003,.027,.025,.117,0,0,.14);
    }else if(tier===4){
      relief(b,0xb36e44,ghost(),0,.028,0,.12,1,-Math.PI/2);
      relief(b,0xffe5c4,ghost(),0,.147,0,.043,.89,-Math.PI/2);
      for(i=-1;i<=1;i+=2)ball(b,0x522c3d,i*.083,.200,-.079,.035,.012,.053);
      ball(b,0x522c3d,0,.2,.036,.034,.014,.04);
      ball(b,0xf29b84,-.152,.194,.014,.03,.01,.025);
      ball(b,0xf29b84,.152,.194,.014,.03,.01,.025);
    }else if(tier===5){
      ball(b,0x335642,0,.234,0,.251,.221,.217);
      ball(b,0x77c461,0,.228,.059,.227,.163,.183,-.18);
      tube(b,0x365e4b,0,.45,0,.085,.129,.175);
      tube(b,0x79b395,0,.528,0,.104,.104,.052);
      tube(b,0xbd8149,0,.578,0,.072,.059,.088,9);
      var tag=new THREE.Shape();tag.moveTo(0,.11);tag.lineTo(.125,0);tag.lineTo(0,-.11);tag.lineTo(-.125,0);tag.closePath();
      relief(b,0xefe09c,tag,0,.268,.206,.018,.74,-.38);
      ball(b,0x488958,0,.269,.235,.023,.036,.017,-.45);
      ball(b,0xc9f588,-.115,.323,.171,.035,.028,.02);
      ball(b,0xbbeb78,.124,.237,.204,.028,.022,.015);
    }else if(tier===6){
      tube(b,0x663b35,0,.045,0,.255,.279,.09,8);
      tube(b,0xfab84d,0,.246,0,.177,.193,.32,8);
      tube(b,0xffe798,0,.277,.06,.092,.137,.27,8);
      for(i=0;i<8;i++){
        a=i*Math.PI/4;x=Math.cos(a)*.202;z=Math.sin(a)*.202;
        box(b,0x793e3a,x,.247,z,.034,.35,.034,0,-a);
      }
      tube(b,0x9d5143,0,.442,0,.132,.278,.113,8);
      tube(b,0x553b38,0,.509,0,.083,.13,.056,8);
      loop(b,0xda9561,0,.567,0,.083,.017,0,0,1,1);
    }else{
      tube(b,0x926356,0,.034,0,.325,.34,.065,16);
      tube(b,0x663950,0,.14,0,.279,.298,.19,16);
      tube(b,0xfb9b91,0,.209,0,.281,.288,.08,16);
      for(i=0;i<8;i++){
        a=i*Math.PI/4;
        ball(b,0xf9a295,Math.sin(a)*.27,.188,Math.cos(a)*.27,.04,.069,.043);
      }
      ball(b,0xffe6cf,0,.423,.008,.195,.168,.156,-.21);
      box(b,0xffe6cf,0,.301,.074,.222,.127,.158,-.20);
      for(i=-1;i<=1;i+=2)ball(b,0x432b33,i*.077,.437,.135,.047,.058,.029,-.32);
      relief(b,0x432b33,triangle(.024,.045),0,.38,.161,.006,.68,-.42);
      for(i=-1;i<=1;i++)box(b,0x9a7166,i*.041,.305,.15,.012,.046,.01,-.2);
    }
    return b.mesh().geometry;
  }
  function item(tier){
    var mesh=new THREE.Mesh(models[tier]||(models[tier]=build(tier)),material);
    mesh.castShadow=true;
    return mesh;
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
  return {item:item,setDressing:setDressing};
})();
