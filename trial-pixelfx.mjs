import {clearFrame, composite, createFrame, createFx} from './vendor/pixelfx/src/core/index.js';
import * as flame from './vendor/pixelfx/src/fx/fire/fireball.js';
import * as tornado from './vendor/pixelfx/src/fx/nature/tornado.js';
import * as ray from './vendor/pixelfx/src/fx/projectiles/laser-bolt.js';
import * as spray from './vendor/pixelfx/src/fx/nature/poison-cloud.js';
import * as pulse from './vendor/pixelfx/src/fx/holy/sunburst.js';
import * as blast from './vendor/pixelfx/src/fx/explosions/plasma-explosion.js';
import * as offer from './vendor/pixelfx/src/fx/pickups/collect-burst.js';
import * as coin from './vendor/pixelfx/src/fx/pickups/coin-spin.js';

const cold = ['#1a2437','#294669','#406d8e','#5b9ab2','#96edff','#b3dcff','#c2dcff','#f2faff'];
const ember = ['#2b1721','#5d2435','#ac494e','#ff9473','#ffad7c','#ffd391','#fff1d9'];
const gold = ['#322119','#634025','#93602f','#ba8343','#dfa35c','#ffca78','#ffd391','#fff1d9'];
const green = ['#181d25','#30283f','#443858','#4e654e','#63824b','#77ac64','#9fe385','#e5f5b5'];
const ritual = ['#24172d','#472d58','#654174','#8c60a4','#b382ce','#d3a6e5','#edc8ff','#fff0e2'];
const wind = {module:tornado,box:[...tornado.meta.size,...tornado.meta.origin.map(n=>-n)],times:[0,1.52],samples:20};
const cues = {
  flame:{module:flame, box:[136,56,-112,-28], times:[0,.65], options:{palette:ember,radius:8,light:.58}, px:.016, flat:true},
  gust:{...wind,px:.016,options:{palette:['#153d53','#245872','#3b8caa','#65c5d3','#a1edef','#bffbff','#e1fffc','#f4fff9'],
    dust:['#294653','#457080','#77b6c1','#a2e3e1','#d1fbef']}},
  gale:{...wind,px:.018,options:{palette:['#3b252d','#614034','#945c36','#cd8e4f','#ffc471','#ffdc91','#ffedb4','#fff8db'],
    dust:['#3d2929','#634138','#8e6344','#bb8f5e','#f2ca8b'],seed:19}},
  ray:{module:ray, box:[88,32,-66,-16], times:[0,.48], options:{palette:cold,length:29,light:.65}, px:.016, flat:true},
  spray:{module:spray, box:[192,68,-96,-61], times:[.12,1.3], options:{palette:green,spread:.82}, px:1/108},
  pulse:{module:pulse, box:[112,112,-56,-56], times:[.20,1.10], options:{palette:cold,rays:6,light:.48}, px:1/46,flat:true},
  blast:{module:blast, box:[176,156,-88,-78], times:[.045,.64], options:{palette:ember,accent:ritual.slice(1,6),light:.72}, px:1/84},
  offer:{module:offer, box:[88,82,-44,-72], times:[.04,.93], options:{palette:ritual,light:.68}, px:.023,duration:660},
  coin:{module:coin, box:[48,48,-24,-40], times:[.10,1.33], options:{palette:gold,light:.70}, px:.027,duration:550}
};
const samples = 10, frames = new Map();

// Each cue has one bounded, lazy cache, reused by all towers and maps.
export function sample(kind,progress,motion){
  const cue=cues[kind], count=cue.samples||samples;
  const index=motion ? Math.floor(Math.max(0,Math.min(1,progress))*(count-1)) : Math.floor(count/3);
  let cache=frames.get(kind);
  if (!cache){
    cache={fx:createFx(cue.module,cue.options),frame:createFrame(...cue.box),textures:[]};
    frames.set(kind,cache);
  }
  const {fx,frame,textures}=cache;
  const [start,end]=cue.times;
  // Stateful presets must be advanced in order, even when a render frame is skipped.
  while (textures.length<=index){
    const time=start+(end-start)*textures.length/(count-1);
    fx.update(time-fx.t);
    clearFrame(frame);
    fx.draw(frame);
    const rgba=composite(frame,new Uint8ClampedArray(frame.w*frame.h*4));
    if(cue.module===tornado){
      for(let j=3;j<rgba.length;j+=4){
        const a=rgba[j]/255;
        rgba[j]=255*(1-(1-a)**2);
      }
    }
    textures.push(PixelArt.effectFrame(frame.w,frame.h,rgba));
  }
  return textures[index];
}

export {cues,samples};
