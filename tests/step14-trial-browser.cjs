const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const { PNG } = require(process.env.PNG_MODULE || 'pngjs');

const root = path.join(__dirname,'..');
const output = fs.mkdtempSync(path.join(os.tmpdir(),'haunted-trial-'));
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png'};
const server = http.createServer((req,res)=>{
  const pathname = new URL(req.url,'http://localhost').pathname;
  if (pathname === '/favicon.ico') return res.writeHead(204).end();
  const file = path.resolve(root,pathname === '/' ? 'index.html' : '.'+pathname);
  if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const state = p => p.evaluate(()=>[JSON.stringify({...localStorage}),document.querySelector('#money').textContent,
  document.querySelector('#wave').textContent,document.querySelector('#vitals').textContent]);
const low = {coins:0,levels:{unlocked:1,stars:{}},blitzBest:0,inventory:{}};
const high = {coins:99999,levels:{unlocked:20,stars:{1:3}},blitzBest:9000,inventory:{hammer:7,rainbow:12}};
function palette(image){
  const {data}=PNG.sync.read(image), values=new Set();
  for (let i=0;i<data.length;i+=68) values.add(`${data[i]>>3}.${data[i+1]>>3}.${data[i+2]>>3}`);
  return values.size;
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const issues=[];
  try {
    const records=[];
    for (const [w,h,fixture] of [[1366,768,low],[390,844,high],[320,568,high],[844,390,low]]){
      const touch=w<=900;
      const context=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch});
      const p=await context.newPage();
      p.on('pageerror',e=>issues.push(e.message));
      p.on('console',msg=>{if(msg.type()==='error')issues.push(msg.text());});
      await p.addInitScript(value=>{
        const key='haunted-shop-save-rebuild-v2';
        if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(value));
      },fixture);
      await p.goto(base+'/');
      await p.locator('#cards button').first().waitFor();
      assert.equal(new URL(p.url()).pathname,'/trial.html');
      assert.equal(await p.getByRole('link',{name:'Classic game'}).getAttribute('href'),'classic.html');
      const storage=(await state(p))[0];
      const click=sel=>touch ? p.locator(sel).tap() : p.locator(sel).click();
      const plot=async cell=>{
        if (w===1366 || w===390) await click(`[data-cell="${cell}"]`);
        else await p.locator('#plot-list').selectOption(String(cell));
      };
      assert.equal(await p.locator('#cards button').count(),3);
      for(const [i,tab] of ['Graveyard','Castle','Highway'].entries()){
        await click(`#levels button:nth-child(${i+1})`);
        const field=p.locator('#field');
        const canvas=await field.screenshot({path:path.join(output,`${w}x${h}-${tab}.png`)});
        assert.ok(palette(canvas)>120,`${w} ${tab}: map unexpectedly blank (${palette(canvas)})`);
        assert.ok(await p.evaluate(()=>{
          const b=document.querySelector('#field').getBoundingClientRect();
          return document.documentElement.scrollWidth===innerWidth &&
            [...document.querySelectorAll('.plot')].every(e=>{
              const r=e.getBoundingClientRect();return r.left>=b.left && r.right<=b.right && r.top>=b.top && r.bottom<=b.bottom;
            }) && document.querySelector('#primary').getBoundingClientRect().height>=44;
        }),`${w} ${tab}: layout`);
      }
      await click('#levels button:nth-child(1)');
      await click('#cards button:nth-child(2)');
      assert.equal(await p.locator('#cards button').count(),1);
      await click('[data-action="free"]'); await plot(16);
      await click('[data-action="free"]'); await plot(40);
      await click('[data-action="free"]'); await plot(22);
      await plot(40);
      await plot(16);
      await click('[data-action="order1"]');
      assert.equal(await p.locator('#money').textContent(),'Workshop 30');
      await plot(5); await click('[data-action="buy"]');
      assert.equal(await p.locator('#money').textContent(),'Workshop 18');
      await plot(40); await plot(15);
      assert.match(await p.locator('#selection').textContent(),/T2/);
      records.push((await state(p)).slice(1));
      await click('#primary');
      const setup=await p.locator('#field').screenshot();
      await p.waitForTimeout(1300);
      await click('#primary');
      assert.equal(await p.locator('#primary').textContent(),'Resume');
      const paused=await p.locator('#clock').textContent();
      await p.waitForTimeout(1300);
      assert.equal(await p.locator('#clock').textContent(),paused);
      assert.notDeepEqual(await p.locator('#field').screenshot(),setup);
      if (w===390) {
        await p.setViewportSize({width:844,height:390});
        await click('#language');
        assert.equal(await p.locator('#primary').textContent(),'继续');
        await click('#language');
        await p.setViewportSize({width:w,height:h});
      }
      if (w===1366 || w===390){
        await click('#primary');
        await p.locator('#cards button').nth(2).waitFor({timeout:30000});
        assert.match(await p.locator('#wave').textContent(),/Phase 2/);
        assert.equal(await p.locator('#money').textContent(),'Workshop 34');
      }
      if (w===1366 || w===390){
        for(const [phase,plots] of [[2,[8,11,39]],[3,[1,17,47]]]){
          await click('#cards button:nth-child(2)');
          for(const cell of plots){
            await click('[data-action="free"]'); await plot(cell);
          }
          await click('#primary');
          if (phase===2) await p.locator('#cards button').nth(2).waitFor({timeout:30000});
        }
        await p.getByRole('button',{name:'Retry trial'}).waitFor({timeout:30000});
        assert.match(await p.locator('#threat').textContent(),/Trial cleared.*Waves resolved 3/);
      }
      assert.equal((await state(p))[0],storage);
      await p.reload();
      await p.locator('#cards button').nth(2).waitFor();
      assert.deepEqual((await state(p)).slice(1),['Workshop 12','Phase 1 · Wave 1/3','HP 10/10']);
      assert.equal((await state(p))[0],storage);
      if (w===390){
        await click('#cards button:nth-child(3)');
        await click('[data-action="free"]'); await plot(16);
        await click('[data-action="craft"]'); await plot(25);
        await click('[data-action="confirm"]');
        await click('[data-action="offer"]');
        assert.equal(await p.locator('#shock').textContent(),'Shock 75%');
        assert.equal(await p.locator('#money').textContent(),'Workshop 12');
      }
      console.log(`${w}x${h}: 3 rendered maps, taps, order, buy, merge, pause, save parity${w===390?', rotation and Chinese':''}`);
      await context.close();
    }
    records.forEach(record=>assert.deepEqual(record,records[0]));
    assert.deepEqual(issues,[]);
    console.log(`Zero browser errors; screenshots: ${output}`);
  } finally {
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
