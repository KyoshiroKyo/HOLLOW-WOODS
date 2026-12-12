import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const [root,out,driver,chrome]=process.argv.slice(2);
const {chromium}=createRequire(import.meta.url)(driver);
const ps=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(root,'server.ps1'),'-NoBrowser'],{windowsHide:true});
let log='',browser;
ps.stdout.on('data',data=>log+=data);
ps.stderr.on('data',data=>log+=data);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
  let url='';
  for(let i=0;i<85;i++){
    url=log.match(/http:\/\/127\.0\.0\.1:\d+\/index\.html/)?.[0]??'';
    if(url||ps.exitCode!==null)break;
    await pause(150);
  }
  assert.ok(url,log);
  const marker=await fetch(new URL('dev04-release.json',url)).then(r=>r.json());
  assert.equal(marker.releaseId,'hw-phaser-dev05-wdn-05-the-last-vigil');
  browser=await chromium.launch({headless:true,executablePath:chrome,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const failures=[],warden=[];
  page.on('pageerror',e=>failures.push(e.message));
  page.on('response',r=>{
    if(r.status()>=400&&r.url().startsWith(new URL(url).origin)&&!r.url().endsWith('/favicon.ico'))failures.push(r.status()+' '+r.url());
    if(/char006\/|VigilAppearance-/.test(r.url()))warden.push(r.url());
  });
  const start=performance.now();
  await page.goto(url);
  await page.waitForFunction(()=>window.__PHASER_GAME__?.scene.isActive('MainMenuScene'),null,{timeout:20000});
  const menuAt=performance.now()-start;
  assert.equal(warden.length,0);
  await page.mouse.click(285,249);
  const runAt=performance.now();
  let ready=false;
  for(let i=0;i<85;i++){
    const state=await page.evaluate(()=>{
      const sys=window.__PHASER_GAME__?.scene;
      return {prologue:sys?.isActive('PrologueScene'),ready:sys?.isActive('GameScene')&&!!sys.keys.GameScene.player?.body};
    });
    if(state.ready){ready=true;break;}
    if(state.prologue)await page.keyboard.press('Space');
    await pause(180);
  }
  const newGameMs=performance.now()-runAt;
  assert.ok(ready);
  assert.equal(warden.length,0);
  assert.deepEqual(failures,[]);
  const data={url,menuMs:Math.round(menuAt),newGameMs:Math.round(newGameMs),wardenDownloadsBeforeQuest:warden.length,failures};
  fs.writeFileSync(path.join(out,'NATIVE_LAUNCHER_QA.json'),JSON.stringify(data,null,2)+'\n');
  console.log(data);
}finally{
  if(browser)await browser.close();
  if(ps.exitCode===null)ps.kill();
}
