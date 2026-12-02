var TrialActors = (function(THREE, Scenery){
  const tau = Math.PI*2;
  const skins = {imp:'skeleton',heavy:'zombie',flying:'ghost',elite:'vampire',boss:'vampire',specter:'ghost'};
  const cube = new THREE.BoxGeometry(1,1,1), inks = new Map();
  const ink = (color,lit) => {
    if (!inks.has(color)) inks.set(color,lit ? new THREE.MeshBasicMaterial({color}) : new THREE.MeshStandardMaterial({color,roughness:1}));
    return inks.get(color);
  };
  function pivot(parent,name,x=0,y=0,z=0){
    const joint = new THREE.Group();
    joint.name = name; joint.position.set(x,y,z); parent.add(joint);
    return joint;
  }
  function box(parent,color,x,y,z,w,h,d,lit=false){
    const mesh=new THREE.Mesh(cube,ink(color,lit));
    mesh.castShadow=!lit;
    mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh);
    return mesh;
  }
  function cat(parent){
    const fur=0x343141, light=0x57516a, cheek=0x77667d, paws=0x262436;
    const body=pivot(parent,'body',0,.27);
    box(body,fur,0,0,-.04,.30,.22,.51);
    box(body,light,0,.045,.15,.28,.22,.18);
    const head=pivot(body,'head',0,.075,.22);
    box(head,light,0,0,.066,.27,.23,.24);
    box(head,cheek,0,-.056,.192,.16,.078,.048);
    box(head,0xa95c73,0,-.027,.222,.055,.034,.024);
    const ears=[],legs=[];
    for (const side of [1,-1]){
      const ear=pivot(head,'ear',side*.097,.095,.034);
      box(ear,fur,0,.062,0,.084,.129,.077);
      box(ear,cheek,0,.056,.042,.048,.080,.010);
      box(ear,light,-side*.015,.134,0,.052,.033,.054);
      box(head,0xffcf6b,side*.078,.023,.191,.057,.036,.014,true);
      box(head,paws,side*.078,.023,.201,.015,.036,.010);
      ears.push(ear);
      for (const front of [true,false]){
        const leg=pivot(parent,`${front?'fore':'hind'}-${side===1?'left':'right'}`,side*.091,.239,front?.15:-.207);
        box(leg,front?light:fur,0,-.089,-.014,.087,.18,.092);
        box(leg,paws,0,-.203,.019,.096,.073,.129);
        legs.push(leg);
      }
    }
    const tail=pivot(body,'tail',0,.071,-.269);
    box(tail,fur,0,.075,-.106,.067,.076,.235).rotation.x=.50;
    const tip=pivot(tail,'tail-tip',0,.121,-.205);
    box(tip,light,0,.069,-.011,.060,.169,.067).rotation.x=.20;
    return {body,head,ears,legs,tail,tip};
  }
  function scarecrow(parent){
    const cloth=0x9a6859, seam=0xc99c73, hay=0xe4b878, cap=0x3c303c, wood=0x67443b;
    const body=pivot(parent,'body',0,.23), head=pivot(body,'head',0,.30);
    box(parent,wood,0,.095,0,.085,.19,.078);
    box(parent,wood,0,.012,0,.14,.027,.127);
    box(body,cloth,0,.069,0,.34,.34,.19);
    box(body,0x5b4655,0,-.112,0,.26,.075,.18);
    box(body,seam,-.08,.06,.101,.093,.105,.026);
    for (let i=0;i<3;i++) box(body,cap,-.11+i*.032,.08-i*.018,.121,.024,.012,.011);
    box(head,hay,0,.093,0,.288,.207,.22);
    box(head,cap,0,.195,0,.38,.055,.31);
    box(head,cap,0,.260,-.025,.228,.123,.21);
    box(head,cloth,0,.216,-.025,.233,.034,.216);
    box(head,wood,0,.053,.117,.094,.024,.024);
    const arms=[];
    for (const side of [1,-1]){
      box(head,cap,side*.065,.107,.116,.042,.038,.02);
      const arm=pivot(body,side===1?'arm-left':'arm-right',side*.153,.185);
      box(arm,cloth,side*.097,0,0,.205,.088,.083);
      box(arm,seam,side*.185,0,0,.035,.099,.088);
      const wrist=pivot(arm,'wrist',side*.194);
      for (let i=0;i<3;i++) box(wrist,hay,side*.055,.033-i*.031,0,.123-i*.018,.021,.064);
      arms.push({arm,wrist,side});
    }
    return {body,head,arms};
  }
  function create(kind){
    const model = new THREE.Group(), shadow = Scenery.contactShadow(model);
    const skin=skins[kind] || kind, boss=kind==='boss', flying=kind==='flying';
    const body=pivot(model,'pose');
    if (skin==='cat' || skin==='scarecrow'){
      const parts=(skin==='cat'?cat:scarecrow)(body);
      return {model,body,shadow,skin,parts,height:skin==='cat'?.21:.32};
    }
    const mesh=Scenery.character(skin);
    const scale=boss?1.64:kind==='heavy'?.92:.74;
    mesh.scale.setScalar(scale);
    mesh.traverse(node=>{if(node.isMesh)node.castShadow=true;});
    body.add(mesh);
    const part = name => mesh.getObjectByName(name);
    const torso=part('torso'), head=part('head'), arms=['left','right'].map(side=>part('arm-'+side));
    const legs=['left','right'].map(side=>part('leg-'+side));
    return {model,body,shadow,skin,torso,head,arms,legs,scale,flying,boss,height:boss?.72:flying?.69:.28};
  }
  const sole=new THREE.Box3();
  function ground(rig,root,surface){
    const feet=rig.parts?.legs||rig.legs?.filter(Boolean), scale=rig.model.scale.y;
    const airborne=rig.flying||rig.frames;
    const lift=airborne||rig.skin==='scarecrow'?Math.max(0,rig.body.position.y*scale):0;
    rig.body.updateWorldMatrix(true,true);
    sole.makeEmpty();
    if(feet?.length)feet.forEach(foot=>sole.expandByObject(foot,true));
    else sole.expandByObject(rig.frames?.find(mesh=>mesh.visible)||rig.body,true);
    // Measure the planted sole in the current pose. Keep actual jumps and winged flight above it.
    root.position.y+=surface+lift-sole.min.y;
    Scenery.placeShadow(rig.shadow,surface-root.position.y,
      rig.size?.footprint ? Math.max(.28,rig.size.footprint*.52) : rig.boss?.60:.34,lift,scale);
  }
  function step(phase){
    const p=phase-Math.floor(phase), swing=.36;
    if (p>=swing) return [.5-(p-swing)/(1-swing),0];
    const up=p/swing;
    return [-.5+up*up*(3-2*up),Math.sin(up*Math.PI)];
  }
  function biteMotion(at,now){
    const phase=(now-at)/180;
    return phase>=0 && phase<1 ? Math.sin(Math.PI*(.12+.88*phase)) : 0;
  }
  function pose(rig,distance,time,moving,motion,bite=0){
    const {body,skin,parts}=rig;
    const idle=motion ? Math.sin(time*3.4) : 0;
    const lunge=motion ? bite : 0;
    let rise=0;
    if (skin==='cat'){
      const phase=distance/.51;
      const gait=moving && motion ? phase : null;
      parts.legs.forEach((leg,i)=>{
        const [z,lift]=gait===null ? [0,0] : step(gait+[0,.25,.5,.75][i]);
        leg.position.z=(i%2===0?.15:-.207)+z*.30;
        leg.position.y=.239+lift*.08;
        leg.rotation.x=lift*.18-z*.22;
      });
      parts.body.position.y=.27+(gait===null ? idle*.010 : Math.sin(phase*tau*2)*.013);
      parts.head.rotation.set(idle*.08+lunge*.34,gait===null?idle*.10:Math.sin(phase*tau)*.10,0);
      parts.ears.forEach((ear,i)=>{ear.rotation.z=(i===0?-1:1)*(.17+idle*.09);});
      parts.tail.rotation.set(idle*.17,Math.sin(time*5)*(motion?.40:0),0);
      parts.tip.rotation.y=idle*.42;
    } else if (skin==='scarecrow'){
      const phase=distance/.49, cycle=phase-Math.floor(phase);
      const jump=moving && motion ? Math.max(0,Math.sin(Math.PI*(cycle-.18)/.82)) : 0;
      rise=.28*jump;
      parts.body.rotation.set(jump*.20+lunge*.29,Math.sin(phase*tau)*(moving&&motion?.17:0),idle*.07+jump*.13);
      parts.head.rotation.set(-jump*.24-lunge*.21,idle*.14,0);
      for (const {arm,wrist,side} of parts.arms){
        arm.rotation.z=side*(.32*jump-.26+idle*.13+lunge*.31);
        wrist.rotation.y=side*(jump*.42+idle*.14-lunge*.53);
      }
    } else if (skin==='ghost'){
      rise=(rig.flying?.35:.085)+(motion?Math.sin(time*5)*.045:0);
      rig.torso.rotation.set(idle*.13+lunge*.37,0,idle*.14);
      rig.torso.scale.y=1+idle*.055;
      rig.arms.forEach((arm,i)=>{arm.rotation.z=(i===0?1:-1)*(-.32+idle*.27);});
    } else {
      const zombie=skin==='zombie', phase=distance/(rig.boss?.66:zombie?.49:.58);
      const stride=moving && motion;
      const sway=stride?Math.sin(phase*tau):0;
      const lean=zombie?.22:rig.boss?.08:.04;
      const baseY=.223184;
      rig.legs.forEach((leg,i)=>{
        const [z,lift]=stride ? step(phase+(i===0?0:zombie?.59:.50)) : [0,0];
        const angle=-z*(zombie?(i===0?1.55:.82):1.45);
        leg.rotation.x=angle;
        leg.position.y=baseY+lift*(zombie?(i===0?.063:.027):.067)-.13*(1-Math.cos(angle));
      });
      rig.torso.rotation.set(lean+idle*.026+sway*(zombie?.13:.044)+lunge*.36,sway*(zombie?.26:.17),sway*(zombie?.19:.09));
      rig.head.rotation.set(-lean*.6+idle*.06-lunge*.29,-sway*.12,zombie ? .12+sway*.13 : -sway*.075);
      rig.arms.forEach((arm,i)=>{
        const side=i===0?1:-1;
        arm.rotation.z=side*((zombie?-.57:-1.13)+lunge*.22)+sway*.12;
        arm.rotation.y=side*((zombie?-.94+idle*.16:-.14)-lunge*.63)+sway*(zombie?.23:.62);
      });
      rise=-.027*rig.scale;
    }
    body.position.y=rise;
    body.position.z=lunge*.15;
  }
  return {create,pose,ground,biteMotion};
})(THREE,BattleScenery);
