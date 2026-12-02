import {clamp, ease, fit, rng, smooth, TAU} from '../../core/index.js';

export const meta = {
  name:'Pumpkin gust',
  desc:'A fast directional gust: pale ribbons spread from the muzzle, rolling dry leaves through two drifting eddies.',
  tags:['nature','wind','directional','leaves'],
  size:[184,104],origin:[12,50],duration:.35,loop:false,fps:30,bg:'dark',
  options:{
    palette:['#6d9392','#96b8ad','#c0d7c6','#ecf4dc'],
    leaves:['#6e5038','#b78a53','#e2b477','#f1d29c'],
    spread:1,seed:11
  }
};

function flutter(p,x,y,a,roll,length,pal,alpha){
  const dx=Math.cos(a),dy=Math.sin(a),w=length*.37*Math.cos(roll);
  const at=(u,v)=>[x+dx*u-dy*v,y+dy*u+dx*v];
  const tail=at(-length*.48,0),tip=at(length*.52,0),rib=at(length*.05,0);
  p.poly([tail,at(-length*.14,w),at(length*.21,w*.72),tip,at(length*.06,-w*.80)],
    pal[w>=0?1:3],alpha);
  p.poly([tail,rib,tip,at(length*.06,-w*.80)],pal[2],alpha);
  p.line(...at(-length*.66,0),...rib,pal[0],alpha*.85);
}

export function draw(p,t,o){
  if(t<0 || t>=meta.duration) return;
  const u=t/meta.duration, C=fit(o.palette,4), L=fit(o.leaves,4);
  const fade=1-smooth(.65,1,u);
  const jet=(1-smooth(.26,.50,u))*smooth(0,.055,u);
  for(let x=0;x<32*ease.outQuart(clamp(u/.17));x++){
    const falloff=jet*(1-x/33), bend=Math.sin(x*.16-u*23)*Math.min(2,x*.17);
    p.blend(x,bend,C[3],falloff*.88);
    p.blend(x,bend+1,C[2],falloff*.74);
  }
  // Advect streaks toward the tips; never sweep a constant radius around the emitter.
  for(let i=0;i<10;i++){
    const R=rng(o.seed,i), core=i<3, lane=core?(i-1)*.34:R.range(-1,1);
    const age=clamp((u-R.range(0,core?.045:.19))/(core?.66:.72));
    if(!age) continue;
    const head=(core?1:.91)*R.range(129,162)*ease.outQuart(age);
    const length=R.range(core?85:25,core?120:57)*(0.30+.70*Math.sin(age*Math.PI*.71));
    const tail=Math.max(0,head-length*(1-smooth(.48,.88,u)));
    if(head-tail<2) continue;
    const widths=R.range(core?4.1:1.8,core?7:3.6), twist=R.range(0,TAU);
    const wave=x=>lane*(3+x*.215)*o.spread+Math.sin(x*.061-twist-u*11)*Math.min(4.5,x*.10);
    const upper=[],lower=[];
    for(let j=0;j<=10;j++){
      const q=j/10, x=tail+(head-tail)*q, y=wave(x);
      const w=widths*Math.pow(Math.sin(q*Math.PI),.65)*(.57+.43*clamp(x/50));
      upper.push([x,y-w*.55]);lower.push([x,y+w*.45]);
    }
    const a=fade*(core?.92:.71)*smooth(0,.14,age);
    p.poly([...upper,...lower.reverse()],C[1],a*.85);
    for(let x=Math.ceil(tail);x<head;x++){
      const q=(x-tail)/(head-tail), crest=a*Math.sin(Math.PI*q)**.72, y=wave(x);
      p.blend(x,y,C[3],crest*.92);
      if(core) p.blend(x,y+1,C[2],crest*.78);
    }
  }
  // Small off-axis eddies move forward with the air, not around the source.
  for(const [i,side] of [[0,-1],[1,1]]){
    const k=clamp((u-.12-i*.09)/.72);
    if(!k || k>=1) continue;
    const x=29+i*9+99*ease.outQuad(k), y=side*(3+x*.14)*o.spread;
    const r=(5+i*2+10*k)*o.spread, a=.87*Math.sin(Math.PI*k)**.65*fade;
    const spin=side*k*TAU*1.9;
    for(let j=0;j<=24;j++){
      const q=j/24, theta=spin+side*q*5.1, radius=r*(.93-q*.73);
      const sx=x+Math.cos(theta)*radius*1.10, sy=y+Math.sin(theta)*radius*.59;
      const ink=a*Math.sin(Math.PI*q)**.56;
      p.blend(sx,sy,C[2],ink);
      p.blend(sx,sy+1,C[1],ink*.78);
    }
    flutter(p,x+Math.cos(spin)*r,y+Math.sin(spin)*r*.55,spin+side*1.4,
      spin*1.6,6+i*2,L,a);
  }
  for(let i=0;i<10;i++){
    const R=rng(o.seed+19,i), delay=R.range(.05,.28), k=clamp((u-delay)/R.range(.67,.85));
    if(!k || k>=1) continue;
    const x=5+R.range(95,145)*ease.outQuad(k), side=R.range(-.90,.90), spin=R.range(0,TAU)+k*R.range(9,17);
    const y=(side*(4+x*.207)+Math.sin(spin)*Math.min(8,x*.10))*o.spread;
    flutter(p,x,y,spin,spin*1.4,R.range(5.8,10),L,fade*smooth(0,.13,k));
  }
}
