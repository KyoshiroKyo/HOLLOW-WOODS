import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import path from 'node:path';
import {serve} from './serve.mjs';
const [windows,out,baseline,driver,chrome]=process.argv.slice(2);
const {chromium}=createRequire(import.meta.url)(driver);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const sha=target=>createHash('sha256').update(fs.readFileSync(target)).digest('hex');
const tree=root=>Object.fromEntries(fs.readdirSync(root,{recursive:true,withFileTypes:true}).filter(x=>x.isFile())
  .map(x=>path.relative(root,path.join(x.parentPath,x.name)))
  .sort().map(name=>[name,sha(path.join(root,name))]));
const old=tree(baseline),packaged=tree(path.join(windows,'game'));
assert.deepEqual(packaged,old,'Windows DEV04 is byte-for-byte preserved.');
const developer=path.join(windows,'developer');
const {files}=JSON.parse(fs.readFileSync(path.join(developer,'wdn-assets','RUNTIME_ASSETS.json'),'utf8'));
for(const item of files)assert.equal(sha(path.join(developer,'wdn-assets',item.file)),item.sha256,item.file);
const native=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(developer,'serve-preview.ps1'),'-NoBrowser','-Port','43837'],
  {windowsHide:true});
let log='';
native.stdout.on('data',d=>log+=d);
native.stderr.on('data',d=>log+=d);
const videoServer=await serve(out);
let browser;
try{
  let origin='';
  for(let attempt=0;attempt<80;attempt++){
    origin=log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]??'';
    if(origin||native.exitCode!==null)break;
    await sleep(150);
  }
  assert.ok(origin,log);
  browser=await chromium.launch({executablePath:chrome,headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:850}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.goto(origin+'/?canvas=1');
  const wait=fn=>page.waitForFunction(fn,null,{timeout:12000});
  await wait(()=>document.body.dataset.ready==='true');
  const state=()=>page.evaluate(()=>window.wardenQA.inspect());
  await page.keyboard.down('x');
  await sleep(80);
  await page.keyboard.up('x');
  await wait(()=>window.wardenQA.inspect().events.some(e=>e.name==='readied'));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await wait(()=>window.wardenQA.inspect().actor?.clip==='mounted/West/idle');
  assert.equal((await state()).events.filter(e=>e.name==='interrupt').length,1);
  await page.keyboard.down('x');
  await sleep(80);
  await page.keyboard.up('x');
  await wait(()=>!!window.wardenQA.inspect().horse?.clip);
  const mounted=await state();
  assert.equal(mounted.detachments,1);
  assert.equal(mounted.actor.form,'dismounted');
  assert.equal(mounted.horse.form,'warhorse');
  const localStorageKeys=await page.evaluate(()=>Object.keys(localStorage));
  assert.equal(localStorageKeys.length,0);
  const videos=[];
  // Use the same local origin for media decode; clips were generated from the
  // Windows bundle in Canvas mode with real keyboard input.
  for(const file of fs.readdirSync(out).filter(file=>/^0\d_.*\.webm$/.test(file))){
    const [width,height]=await page.evaluate(async url=>{
      const video=document.createElement('video');
      video.src=url;
      return new Promise((resolve,reject)=>{
        video.onloadeddata=()=>resolve([video.videoWidth,video.videoHeight]);
        video.onerror=()=>reject(Error(url));
      });
    },videoServer.origin+'/'+file);
    assert.equal(width,1280);
    assert.equal(height,762);
    videos.push({file,width,height});
  }
  assert.equal(videos.length,6);
  assert.deepEqual(errors,[]);
  const evidence={windowsGameFilesIdentical:Object.keys(old).length,previewAssetsChecked:files.length,windowsPowerShellURL:origin,
    previewSaveKeys:localStorageKeys,videos,errors,interruptsExactlyOnce:true,previewTransition:mounted};
  fs.writeFileSync(path.join(out,'WINDOWS_NATIVE_QA.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({gameFiles:Object.keys(old).length,assets:files.length,videos:videos.length,errors}));
}finally{
  if(browser)await browser.close();
  native.kill();
  await videoServer.close();
}
