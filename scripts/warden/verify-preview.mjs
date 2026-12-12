import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {serve} from './serve.mjs';
const [folder,out,driver,chrome,mode='videos']=process.argv.slice(2);
const browser=await createRequire(import.meta.url)(driver).chromium.launch({
  executablePath:chrome,headless:true,args:['--enable-unsafe-swiftshader','--no-proxy-server'],
});
const server=await serve(folder);
const page=await browser.newPage({viewport:{width:1320,height:1000}});
const failures=[],report={tests:[],videos:[],benchmarks:[]};
page.on('pageerror',e=>failures.push(e.message));
page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(server.origin))failures.push(r.status()+' '+r.url());});
const inspect=()=>page.evaluate(()=>window.wardenQA.inspect());
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:9000});
const at=id=>wait(id=>window.wardenQA.inspect().actor?.clip===id&&!window.wardenQA.inspect().actor.pending,id);
const marker=(name,block)=>wait(([name,block])=>window.wardenQA.inspect().events.some(e=>e.name===name&&(!block||e.block===block)),[name,block]);
const sleep=ms=>page.waitForTimeout(ms);
const tap=async k=>{await page.keyboard.down(k);await sleep(65);await page.keyboard.up(k);};
async function hold(keys,ms){
  for(const key of keys)await page.keyboard.down(key);
  try{await sleep(ms);}finally{for(const key of [...keys].reverse())await page.keyboard.up(key);}
}
async function choose(form,direction){
  await page.selectOption('#form',form);
  await page.selectOption('#direction',direction);
  await at(form+'/'+direction+'/idle');
  // A second selection of the current form/direction may be a no-op in the menu.
  await page.locator('#stage').focus();
}
async function e2e(name,fn){
  console.log(name);
  const result=await fn();
  report.tests.push({name,result});
  return result;
}
async function capture(name,fn){
  if(mode==='perf')return fn();
  await page.evaluate(()=>{
    const source=document.querySelector('#game canvas'),overlay=document.createElement('canvas');
    overlay.width=source.width;overlay.height=source.height+42;
    const ctx=overlay.getContext('2d');
    const stream=overlay.captureStream(60);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:5600000});
    const chunks=[];
    let frame;
    const recording=new Promise(resolve=>{
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onstop=()=>{
        cancelAnimationFrame(frame);
        stream.getTracks().forEach(track=>track.stop());
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));
      };
    });
    const draw=()=>{
      ctx.fillStyle='#151c17';ctx.fillRect(0,0,overlay.width,42);
      ctx.fillStyle='#e4c995';ctx.font='21px system-ui';
      const sel=document.getElementById('quality');
      ctx.fillText('CHAR-006  ·  '+sel.value+'  ·  '+document.getElementById('status').textContent,16,28);
      ctx.drawImage(source,0,42);
      frame=requestAnimationFrame(draw);
    };
    draw();
    recorder.start(250);
    window.stopWardenCapture=()=>{recorder.stop();return recording;};
  });
  const start=performance.now();
  let result;
  try{result=await fn();}finally{
    const binary=Buffer.from(await page.evaluate(()=>window.stopWardenCapture()),'base64');
    assert.ok(binary.subarray(0,4).equals(Buffer.from('1a45dfa3','hex'))&&binary.length>20000,name);
    const file=name+'.webm';
    fs.writeFileSync(path.join(out,file),binary);
    report.videos.push({file,seconds:+((performance.now()-start)/1000).toFixed(2),bytes:binary.length});
  }
  return result;
}
async function threeClips(form,dir,attacks){
  await choose(form,dir);
  let result;
  for(const action of attacks){
    const id=form+'/'+dir+'/'+action;
    await tap('j');
    await at(id);
    await marker('completion',id);
    await at(form+'/'+dir+'/idle');
    result=await inspect();
    const names=result.events.filter(e=>e.block===id).map(e=>e.name);
    assert.deepEqual(names,['telegraph','contact','recovery','completion']);
  }
  assert.equal(result.contacts,attacks.length);
  assert.equal(result.hits,attacks.length);
  return {contact:result.contacts,hits:result.hits,facing:dir};
}
try{
  await page.goto(server.origin+(mode==='perf'?'/?webgl=1':'/?canvas=1'));
  await page.waitForSelector('body[data-ready=true]',{timeout:18000});
  if(mode==='perf'){
    async function sample(label,act,duration=1700){
      const old=await inspect(),begin=performance.now();
      await page.evaluate(()=>window.wardenQA.clearTicks());
      await act();
      await sleep(duration);
      const row=await page.evaluate(()=>{
        const t=window.wardenQA.ticks().filter(x=>x>0).sort((a,b)=>a-b);
        const pick=p=>t[Math.max(0,Math.ceil(t.length*p)-1)]??null;
        return {samples:t.length,fps:t.length?(1000*t.length/t.reduce((a,b)=>a+b,0)):null,
          p95Ms:pick(.95),p99Ms:pick(.99),heap:performance.memory?.usedJSHeapSize??null,
          atlas:window.wardenQA.inspect().atlas,renderer:window.wardenQA.renderer()};
      });
      report.benchmarks.push({label,elapsedMs:performance.now()-begin,atlasBefore:old.atlas,...row});
    }
    for(let i=0;i<3;i++){
      await sample('Mounted',()=>choose('mounted','West'));
      await sample('Dismounted',()=>choose('dismounted','East'));
      await choose('mounted','West');
      await sample('Mounted → Dismounted',async()=>{
        await tap('x');
        await at('dismounted/West/idle');
      },250);
      await sample('Scene Shutdown',async()=>{
        await page.click('#zone');
        await page.waitForSelector('body[data-ready=stopped]');
      },100);
      await page.click('#zone');
      await page.waitForSelector('body[data-ready=true]');
    }
    report.shutdown=await page.evaluate(()=>window.wardenQA.shutdown());
    assert.ok(report.shutdown.every(row=>row.resident===0&&row.actors===0));
  }else{
    if(mode==='collision'){
      const prior=JSON.parse(fs.readFileSync(path.join(out,'WARDEN_QA.json'),'utf8'));
      report.tests=prior.tests.slice(0,5);
      report.videos=prior.videos.slice(0,5);
    }else{
    await e2e('Movement and Turn',()=>capture('01_WARDEN_RUNTIME_MOVEMENT',async()=>{
      await choose('dismounted','West');
      const start=(await inspect()).actor.point;
      await hold(['a'],520);
      await hold(['a','Shift'],450);
      await at('dismounted/West/idle');
      const after=(await inspect()).actor.point;
      assert.ok(start[0]-after[0]>30);
      await page.keyboard.down('w');
      await at('dismounted/West/turnNorth');
      await page.keyboard.down('d');
      await page.keyboard.up('w');
      try{
        await marker('facing_commit','dismounted/North/turnEast');
        await at('dismounted/East/walk');
      }finally{await page.keyboard.up('d');}
      await at('dismounted/East/idle');
      await hold(['g'],260);
      await at('dismounted/East/idle');
      await tap('k');
      await at('dismounted/East/dodge');
      await at('dismounted/East/idle');
      return {distanceX:start[0]-after[0],facing:(await inspect()).actor.facing};
    }));
    await e2e('Mounted Spear I/II',()=>capture('02_WARDEN_MOUNTED_COMBAT',()=>threeClips('mounted','West',['spearAttack','spearAttackII'])));
    await e2e('Dismounted sword I/II/III',()=>capture('03_WARDEN_DISMOUNTED_COMBAT',async()=>{
      const result=await threeClips('dismounted','South',['swordAttack','swordAttackII','swordAttackIII']);
      for(const action of ['hurt','stagger','defeat']){
        await page.click('[data-act="'+action+'"]');
        await at('dismounted/South/'+action);
        await marker('completion','dismounted/South/'+action);
      }
      return result;
    }));
    await e2e('Dismount four directions',()=>capture('04_WARDEN_FORM_TRANSITION',async()=>{
      const rows=[];
      for(const dir of ['North','East','South','West']){
        await choose('mounted',dir);
        await tap('x');
        const id='mounted/'+dir+'/dismount';
        await marker('handoff',id);
        let live=await inspect();
        assert.equal(live.actor.form,'dismounted');
        assert.ok(live.actor.horseRoot&&!live.horse);
        if(dir==='East'){
          await page.click('#pause');
          live=await inspect();
          await sleep(320);
          assert.equal((await inspect()).actor.frame,live.actor.frame);
          await page.click('#pause');
        }
        if(dir==='South')await tap('Escape');
        await at('dismounted/'+dir+'/idle');
        await wait(()=>!!window.wardenQA.inspect().horse?.clip);
        const done=await inspect();
        assert.equal(done.detachments,1);
        for(const name of ['handoff','rider_grounded','soulblade_visible','completion'])assert.equal(done.events.filter(e=>e.name===name&&e.block===id).length,1);
        rows.push({direction:dir,rider:done.actor.point,horse:done.horse.point});
      }
      await tap('b');
      await hold(['a','Shift'],520);
      const result=await inspect();
      assert.equal(result.controlled,'warhorse');
      assert.deepEqual(result.actor.point,rows.at(-1).rider);
      assert.ok(result.horse.point[0]<rows.at(-1).horse[0]-10);
      return rows;
    }));
    await e2e('Soulfire HIGH/MEDIUM/LOW',()=>capture('05_SOULFIRE_AND_GRAPHICS_QUALITY',async()=>{
      await choose('dismounted','North');
      const rows=[];
      for(const grade of ['HIGH','MEDIUM','LOW']){
        await page.selectOption('#quality',grade);
        await page.click('[data-act="soulRecognition"]');
        await at('dismounted/North/soulRecognition');
        await sleep(310);
        await page.locator('#game canvas').screenshot({path:path.join(out,'soulfire-'+grade+'.png')});
        const live=await inspect();
        assert.equal(live.quality,grade);
        await at('dismounted/North/idle');
        rows.push(grade);
      }
      await page.click('[data-act="soulAwakening"]');
      await at('dismounted/North/soulAwakening');
      await at('dismounted/North/idle');
      return rows;
    }));
    }
    await e2e('Native Tiled collision and detour',()=>capture('06_WARDEN_TILED_WORLD_PREVIEW',async()=>{
      await choose('mounted','East');
      await page.keyboard.down('s');
      try{await wait(()=>window.wardenQA.inspect().actor.point[1]>=506);}
      finally{await page.keyboard.up('s');}
      await at('mounted/South/idle');
      await hold(['d','Shift'],3450);
      await at('mounted/East/idle');
      const blocked=await inspect();
      assert.ok(blocked.actor.point[0]>=930&&blocked.actor.point[0]<=945.1,JSON.stringify(blocked.actor.point));
      assert.ok(blocked.actor.point[1]>=488&&blocked.actor.point[1]<544,JSON.stringify(blocked.actor.point));
      await page.keyboard.down('w');
      await page.keyboard.down('Shift');
      try{await wait(()=>window.wardenQA.inspect().actor.point[1]<=454);}
      finally{await page.keyboard.up('w');await page.keyboard.up('Shift');}
      await at('mounted/North/idle');
      await page.keyboard.down('d');
      await page.keyboard.down('Shift');
      try{await wait(()=>window.wardenQA.inspect().actor.point[0]>=1040);}
      finally{await page.keyboard.up('d');await page.keyboard.up('Shift');}
      await at('mounted/East/idle');
      const detour=await inspect();
      assert.ok(detour.actor.point[0]>1025);
      return {blocked:blocked.actor.point,detour:detour.actor.point};
    }));
    await e2e('Cancel before handoff and zone shutdown / reopen',async()=>{
      await choose('mounted','West');
      await tap('x');
      await marker('readied','mounted/West/dismount');
      await tap('Escape');
      await at('mounted/West/idle');
      const cancelled=await inspect();
      assert.equal(cancelled.detachments,0);
      assert.ok(!cancelled.events.some(e=>e.name==='handoff'));
      for(let i=0;i<5;i++){
        await page.click('#zone');
        await page.waitForSelector('body[data-ready=stopped]');
        await page.click('#zone');
        await page.waitForSelector('body[data-ready=true]');
      }
      const rows=await page.evaluate(()=>window.wardenQA.shutdown());
      assert.equal(rows.length,5);
      assert.ok(rows.every(row=>row.resident===0&&row.actors===0));
      return rows;
    });
  }
}finally{
  report.errors=failures;
  fs.writeFileSync(path.join(out,mode==='perf'?'WARDEN_PERFORMANCE.json':'WARDEN_QA.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
  await server.close();
}
assert.deepEqual(failures,[]);
