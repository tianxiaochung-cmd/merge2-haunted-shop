const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {PNG}=require(process.env.PNG_MODULE||'pngjs');

const root=path.resolve(__dirname,'..');
const output=process.env.QA_OUTPUT||fs.mkdtempSync(path.join(os.tmpdir(),'haunted-tornado-'));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'};
const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(file===path.join(root,'favicon.ico'))return res.writeHead(204).end();
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();
  res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

function installCapture(){
  const native=requestAnimationFrame;
  const qa=window.tornadoQA={frames:[],seen:{},frozen:false,pending:[]};
  window.requestAnimationFrame=fn=>native(t=>qa.frozen?qa.pending.push(fn):fn(t));
  qa.resume=()=>{qa.frozen=false;for(const fn of qa.pending.splice(0))requestAnimationFrame(fn);};
  let patched=false;
  function watch(){
    if(!window.TrialEffects){native(watch);return;}
    if(patched)return;
    patched=true;
    const create=TrialEffects.create;
    TrialEffects.create=function(group,xy,camera,...args){
      const effect=create(group,xy,camera,...args),root=group.children.at(-1),draw=effect.draw;
      effect.draw=function(run,...args){
        draw.call(this,run,...args);
        const shots=run.combat.visuals.filter(s=>s.kind==='wind'&&s.tier===2);
        const views=root.children.filter(v=>v.name==='Attack FX: gust');
        const live=new Set(shots.map(s=>s.id));
        for(const row of Object.values(qa.seen))if(!live.has(row.id))row.ended=true;
        shots.forEach((s,i)=>{
          const row=qa.seen[s.id]??={id:s.id,visible:false,texture:false,ended:false};
          const sprite=views[i]?.children[0];
          row.texture||=!!sprite?.material.map;
          row.visible||=!!sprite?.visible;
          if(!sprite?.visible||!sprite.material.map||qa.frames.length>=2||row.captured||
            run.time-s.start<480||run.time-s.start>1050)return;
          const render=sprite.onAfterRender;
          sprite.onAfterRender=function(renderer,...args){
            render.call(this,renderer,...args);
            sprite.onAfterRender=render;
            if(qa.frozen||qa.frames.length>=2)return;
            const canvas=renderer.domElement,rect=canvas.getBoundingClientRect();
            const project=v=>{
              v.applyMatrix4(sprite.matrixWorld).project(camera);
              return [(v.x+1)*rect.width/2,(1-v.y)*rect.height/2];
            };
            const [x,y]=project(new THREE.Vector3()),[a,b]=project(new THREE.Vector3(.5,.5,0));
            qa.frames.push({x,y,w:2*Math.abs(a-x),h:2*Math.abs(b-y),id:s.id,age:run.time-s.start,
              alpha:sprite.material.opacity,texture:!!sprite.material.map,rectWidth:rect.width});
            row.captured=true;qa.frozen=true;
          };
        });
      };
      return effect;
    };
  }
  native(watch);
}

function windPixels(buffer,frame){
  const {width,height,data}=PNG.sync.read(buffer),scale=width/frame.rectWidth;
  const {x,y,w,h}=frame;
  let count=0,minX=Infinity,maxX=-1,minY=Infinity,maxY=-1;
  for(let row=Math.max(0,Math.floor((y-h/2)*scale));row<Math.min(height,(y+h/2)*scale);row++)
    for(let col=Math.max(0,Math.floor((x-w/2)*scale));col<Math.min(width,(x+w/2)*scale);col++){
      const i=(row*width+col)*4,[r,g,b]=data.subarray(i,i+3);
      if(r<125||g<187||b<175||g-r<12||g-b>35||b-r<5)continue;
      count++;minX=Math.min(minX,col);maxX=Math.max(maxX,col);minY=Math.min(minY,row);maxY=Math.max(maxY,row);
    }
  return {count, width:(maxX-minX+1)/scale, height:(maxY-minY+1)/scale};
}

async function main(){
  fs.mkdirSync(output,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const errors=[];
    for(const mode of ['trial','classic']) for(const [width,height,touch] of [[1366,768,false],[844,390,true],[568,320,true]]){
      const p=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error')errors.push(`${m.text()} ${m.location().url}`);});
      await p.addInitScript(installCapture);
      const press=el=>touch?el.tap():el.click();
      const base=process.env.QA_FILE?`file://${root}`:`http://127.0.0.1:${server.address().port}`;
      await p.goto(`${base}/${mode==='trial'?'index':mode}.html`);
      const canvas=p.locator(mode==='trial'?'#battle':'#canvas-wrapper canvas');
      if(mode==='trial'){
        const link=p.getByRole('link',{name:/Workshop Trials/});
        await link.waitFor();
        const bounds=await link.locator('strong').boundingBox();
        assert.ok(bounds && bounds.y>=0 && bounds.y+bounds.height<=height,'Trial title is visible without scrolling');
        await p.screenshot({path:path.join(output,`menu-${width}x${height}.png`),fullPage:true});
        await press(p.locator('#language-switch'));
        assert.ok(await p.getByRole('link',{name:/工坊试炼/}).isVisible());
        await press(p.locator('#language-switch'));
        if(touch)await link.tap();
        else{await link.focus();await p.keyboard.press('Enter');}
        await p.waitForURL('**/trial.html');
        await press(p.locator('#cards button').nth(2));
        await press(p.locator('#primary'));
      }else{
        await press(p.locator('#mode-levels'));
        await press(p.locator('[data-level="1"]'));
        await press(p.locator('#challenge-actions .btn-primary'));
      }
      const evidence=[];
      for(let cast=0;cast<2;cast++){
        await p.waitForFunction(n=>window.tornadoQA.frames.length>n,cast,{timeout:45000,polling:100}).catch(async error=>{
          console.log(mode,width,await p.evaluate(()=>window.tornadoQA.seen));throw error;
        });
        const frame=await p.evaluate(n=>window.tornadoQA.frames[n],cast);
        const name=`${mode}-${width}x${height}-cast-${cast+1}.png`;
        const buffer=await canvas.screenshot({path:path.join(output,name),scale:'css'});
        evidence.push({...frame,ink:windPixels(buffer,frame)});
        await p.evaluate(()=>window.tornadoQA.resume());
      }
      console.log(mode,width,height,JSON.stringify(evidence));
      if(!process.env.TORNADO_DIAGNOSTIC)for(const {texture,ink} of evidence){
        assert.ok(texture&&ink.count>=105&&ink.height>=23,`${mode} ${width}: ${JSON.stringify(ink)}`);
      }
      await p.close();
    }
    assert.deepEqual(errors,[]);
    console.log(`Zero browser errors; screenshots: ${output}`);
  }finally{await browser.close();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
