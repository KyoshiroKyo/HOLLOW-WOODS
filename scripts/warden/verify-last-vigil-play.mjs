import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const [game,out,driver,chrome,oldCourt,root='.',mode='full']=process.argv.slice(2);
const {chromium}=createRequire(import.meta.url)(driver);
const server=await serve(game);
const browser=await chromium.launch({headless:true,executablePath:chrome,args:['--enable-unsafe-swiftshader','--no-proxy-server']});
const context=await browser.newContext({viewport:{width:1280,height:720},
  ...(mode==='full'?{recordVideo:{dir:path.join(out,'video-temp'),size:{width:1280,height:720}}}:{})});
const page=await context.newPage();
const plot=JSON.parse(fs.readFileSync(path.join(root,'src/data/lastVigil.json'),'utf8'));
const byId=Object.fromEntries(plot.sites.map(row=>[row[0],row]));
const seed=JSON.parse(fs.readFileSync(oldCourt,'utf8'));
seed.currentQuestId='Q04_ANCIENT_RUNES';
const flagSet=['main_quest_reached:Q04_ANCIENT_RUNES','talked_to_neris','boss_hooded_knight_defeated','campfire_knight_q3_completed','mordric_memory_intro_heard'];
seed.flags=[...new Set([...seed.flags,...flagSet])];
if(seed.questFlags&&!Array.isArray(seed.questFlags))for(const key of flagSet)seed.questFlags[key]=true;
seed.zoneId='deep_forest';
seed.playerPos={x:3114,y:-354};
if(seed.player)seed.player={...seed.player,x:3114,y:-354};
seed.checkpointName='QA WDN-05 · trạng thái trước nhận Phiên Gác';
const key='hollow_woods_v1_savegame';
const localKey='p2game:standalone:kv:hw_save_slot_1';
const log=[],failures=[],captures=[],requests=[];
page.on('pageerror',e=>failures.push(e.message));
page.on('console',msg=>{if(msg.text().includes('Last Vigil'))console.log(msg.text());});
page.on('response',r=>{
  if(!r.url().startsWith(server.origin))return;
  if(r.status()>=400&&!r.url().endsWith('/favicon.ico')&&!r.url().includes('/__hw_local_save'))failures.push(r.status()+' '+r.url());
  if(r.url().includes('/char006/'))requests.push(r.url());
});
const sleep=ms=>page.waitForTimeout(ms);
const P=(fn,arg)=>page.evaluate(fn,arg);
const until=async(fn,arg,timeout=9000)=>{
  try{await page.waitForFunction(fn,arg,{timeout});}
  catch(e){throw Error(e.message+' '+JSON.stringify(await sample().catch(()=>null)).slice(0,2500));}
};
const sample=()=>P(()=>{
  const g=window.__PHASER_GAME__?.scene.getScene('GameScene');
  if(!g?.player)return {};
  const foot=g.player.getFootPosition();
  return {zone:g.currentZoneId,x:g.player.x,y:g.player.y,foot:[foot.x,foot.y],key:g.dialogueSystem?.activeDialogueKey,
    choice:g.dialogueSystem?.isShowingChoices,flags:[...g.playerState.flags].filter(x=>x.startsWith('wdn05_')),
    journal:g.playerState.unlockedLore.filter(x=>x.id.startsWith('lore_wdn05_')).map(x=>x.id),
    quest:g.playerState.quests.get('SQ10_LAST_VIGIL')?.tasks,
    main:g.playerState.getStoryQuestId(),identity:g.playerState.canRevealPlayerIdentity(),
    boss:g.wildlifeSystem?.getHoodedKnight()?.active??false,
    mordric:g.npcs.filter(x=>x.spec.id==='npc_mordric').map(n=>[n.x,n.y]),
    holder:g.lastVigil?.inspect()};
});
async function load(save,reset=false){
  if(reset)await page.goto(server.origin+'/');
  if(save){
    const token=String(Date.now())+'-'+Math.random().toString(36).slice(2);
    await page.addInitScript(({key,localKey,save,token})=>{
      if(new URL(location.href).searchParams.get('wdnSeed')!==token)return;
      const raw=JSON.stringify(save);
      localStorage.setItem(key,raw);
      localStorage.setItem(localKey,raw);
      localStorage.setItem('p2game:standalone:kv:progress',raw);
    },{key,localKey,save,token});
    await page.goto(server.origin+'/?wdnSeed='+token);
    await P(()=>history.replaceState(null,'','/'));
  }
  await until(()=>window.__PHASER_GAME__?.scene.isActive('MainMenuScene'),null,22000);
  await page.mouse.click(288,306);
  await until(()=>{
    const g=window.__PHASER_GAME__?.scene.getScene('GameScene');
    return g?.scene.isActive()&&g.player?.body&&g.lastVigil&&!g.isTransitioning&&!g.isCinematicPilotActive;
  },null,26000);
  await sleep(650);
}
async function snapshot(name){
  const state=await sample();
  log.push({name,state});
  console.log(name,JSON.stringify(state).slice(0,1100));
  return state;
}
async function down(button,ms){
  await page.keyboard.down(button);
  try{await sleep(ms);}finally{await page.keyboard.up(button);}
}
async function fixtureNear(zone,x,y){
  const now=await sample();
  if(now.zone!==zone){
    const save=await P(()=>window.__PHASER_GAME__.scene.getScene('GameScene').captureCurrentSaveState('QA route restart'));
    save.zoneId=zone;
    save.playerPos={x,y};
    if(save.player)save.player={...save.player,x,y};
    await load(save);
    log.push({type:'QA Fixture',action:'Continue to chapter region with saved quest state',zone,x,y});
  }else{
    await P(({x,y})=>{
      const g=window.__PHASER_GAME__.scene.getScene('GameScene');
      g.player.forceUnlockActionState();
      g.player.body.reset(x,y);
      g.player.body.updateFromGameObject();
    },{x,y});
    log.push({type:'QA Fixture',action:'Place player near authored site in current region',zone,x,y});
    await sleep(500);
  }
}
async function walkToward(x,y,count=15){
  for(let step=0;step<count;step++){
    const state=await sample();
    const dx=x-state.foot[0],dy=y-state.foot[1];
    if(Math.hypot(dx,dy)<13)return true;
    const horizontal=Math.abs(dx)>Math.abs(dy);
    const key=horizontal?(dx>0?'KeyD':'KeyA'):(dy>0?'KeyS':'KeyW');
    await down(key,Math.min(330,Math.max(60,Math.abs(horizontal?dx:dy)*7)));
  }
  return false;
}
async function atSite(id){
  const [,zone,x,y]=byId[id];
  const state=await sample();
  const close=state.zone===zone&&Math.hypot(state.foot[0]-x,state.foot[1]-y)<=160;
  if(close&&await walkToward(x-10,y,9)){
    log.push({type:'Natural Gameplay',action:'Walk to interactable',id,zone});
  }else{
    await fixtureNear(zone,x-20,y-5);
    await down('KeyD',95);
  }
  await until(id=>window.__PHASER_GAME__.scene.getScene('GameScene').lastVigil.inspect().site===id,id);
}
const has=flag=>until(flag=>window.__PHASER_GAME__.scene.getScene('GameScene').playerState.hasFlag(flag),flag);
const dialogue=name=>until(name=>window.__PHASER_GAME__.scene.getScene('GameScene').dialogueSystem.activeDialogueKey===name,name);
async function finish(){
  for(let i=0;i<21;i++){
    const state=await sample();
    if(!state.key)return;
    if(state.choice)throw Error('Expected statement, found choices '+state.key);
    await page.keyboard.press('Enter');
    await sleep(315);
  }
  throw Error('Dialogue did not finish');
}
async function choose(number){
  for(let count=0;count<14&&!(await sample()).choice;count++){
    await page.keyboard.press('Enter');await sleep(315);
  }
  assert.ok((await sample()).choice);
  await sleep(250);
  await page.keyboard.press(String(number));
  await sleep(280);
}
async function searchTalk(name,npcId){
  const p=await P(id=>{
    const g=window.__PHASER_GAME__.scene.getScene('GameScene');
    const n=g.npcs.find(n=>n.spec.id===id);
    if(!n)return null;
    return [n.x,n.y];
  },npcId);
  assert.ok(p,npcId);
  await fixtureNear((await sample()).zone,p[0],p[1]+48);
  await down('KeyW',155);
  await sleep(260);
  await page.keyboard.press('KeyE');
  await dialogue(name);
}
async function saveCheck(name){
  const snap=await P(()=>window.__PHASER_GAME__.scene.getScene('GameScene').captureCurrentSaveState('WDN-05 test'));
  assert.equal(snap.saveSchemaVersion,3);
  assert.ok(!Object.keys(snap).some(k=>/atlas|clock|frameIndex/i.test(k)));
  log.push({name,schema:snap.saveSchemaVersion,zone:snap.zoneId,
    flags:snap.flags.filter(flag=>flag.startsWith('wdn05_')),lore:snap.unlockedLoreIds.filter(id=>id.startsWith('lore_wdn05_'))});
  return snap;
}
async function record(name,action){
  if(mode==='probe')return action();
  await P(()=>{
    const game=window.__PHASER_GAME__,canvas=game.canvas;
    const stream=canvas.captureStream(30);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3600000});
    const chunks=[];
    const output=new Promise(resolve=>{
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recorder.onstop=()=>{
        for(const track of stream.getTracks())track.stop();
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));
      };
    });
    recorder.start(120);
    window.wdnStopShot=()=>{recorder.stop();return output;};
  });
  let result;
  try{result=await action();}finally{
    const bytes=await P(()=>window.wdnStopShot?.()).catch(()=>null);
    if(bytes){
      const buffer=Buffer.from(bytes,'base64');
      assert.ok(buffer.length>12000,name+' produced too few bytes');
      fs.writeFileSync(path.join(out,name+'.webm'),buffer);
      captures.push({name,bytes:buffer.length});
    }
  }
  return result;
}
try{
  await page.goto(server.origin+'/');
  await until(()=>window.__PHASER_GAME__?.scene.isActive('MainMenuScene'),null,20000);
  assert.equal(requests.length,0);
  if(mode==='sight'){
    const steps=['accepted','hoof','ember','traces','ledger','stone1','stone2','stone3','oath_read','vaelen_heard'];
    seed.flags.push(...steps.map(s=>'wdn05_'+s));
    for(const step of steps)seed.questFlags['wdn05_'+step]=true;
    seed.zoneId='sub_whispering_clearing';
    seed.playerPos={x:1896,y:-114};
    seed.player={...seed.player,x:1896,y:-114};
    await load(seed);
    await atSite('watch');
    await page.keyboard.press('KeyE');
    await sleep(2800);
    console.log('SIGHT DIAGNOSTIC',JSON.stringify(await sample()));
    console.log('ASSET REQUESTS',requests);
    await page.screenshot({path:path.join(out,'sight-diagnostic.png')});
    await has('wdn05_sighting');
  }else{
  await load(seed);
  assert.equal(requests.length,0,'No Warden before quest');
  const old=await snapshot('DEV04-shaped save loads');
  assert.equal(old.mordric.length,1);
  assert.equal(old.boss,false);
  await saveCheck('before accept');
  await record('01_MORDRIC_QUEST_INTRO',async()=>{
    await searchTalk('wdn05_mordric_offer','npc_mordric');
    await choose(5);
    await dialogue('wdn05_mordric_defer');
    await finish();
    assert.equal((await sample()).flags.includes('wdn05_accepted'),false);
    await searchTalk('wdn05_mordric_offer','npc_mordric');
    await choose(1);
    await dialogue('wdn05_mordric_rider');
    await choose(2);
    await dialogue('wdn05_mordric_accept');
    await finish();
    await has('wdn05_accepted');
    await page.keyboard.press('KeyJ');await sleep(600);
    await page.screenshot({path:path.join(out,'journal-chapter-I.png')});
    await page.keyboard.press('KeyJ');await sleep(250);
  });
  const accepted=await saveCheck('accepted');
  await fixtureNear(...byId.hoof.slice(1,4));
  await record('02_TRAILS_OF_SOULFIRE',async()=>{
    await atSite('hoof');
    await page.keyboard.press('KeyE');
    await has('wdn05_hoof');
    await saveCheck('after first clue');
    await atSite('ember');
    await page.keyboard.press('KeyE');
    await has('wdn05_traces');
    await sleep(400);
  });
  if(await walkToward(2080,62,12)){
    await down('KeyW',1150);
    const crossed=await sample();
    log.push({type:'Natural Gameplay',action:'Crooked Path northern portal',result:crossed.zone,foot:crossed.foot});
  }
  await fixtureNear(...byId.ledger.slice(1,4));
  await atSite('ledger');
  await page.keyboard.press('KeyE');
  await has('wdn05_ledger');
  await fixtureNear(...byId.stone1.slice(1,4));
  for(const id of ['stone2','stone1','stone3','stone2','stone1','stone2','stone3']){
    await atSite(id);
    await page.keyboard.press('KeyE');
    await sleep(200);
    console.log('Stone',id,(await sample()).flags.join(','));
  }
  await has('wdn05_oath_read');
  await fixtureNear('outer_woods',1435,754);
  await record('03_VAELEN_AND_NAMELESS_OATH',async()=>{
    await searchTalk('wdn05_vaelen_oath','npc_campfire_knight');
    await finish();
    await has('wdn05_vaelen_heard');
    await sleep(600);
  });
  const vaelen=await saveCheck('after Vaelen');
  assert.equal((await sample()).main,old.main);
  await fixtureNear(...byId.watch.slice(1,4));
  await record('04_HOOFBEATS_IN_THE_MIST',async()=>{
    await atSite('watch');
    await page.keyboard.press('KeyE');
    await until(()=>window.__PHASER_GAME__.scene.getScene('GameScene').lastVigil.inspect().appearance?.phase==='approach',null,13000);
    await sleep(400);
  });
  const midway=await saveCheck('during sighting before commit');
  assert.ok(!midway.flags.includes('wdn05_sighting'));
  await load(midway);
  await record('05_FIRST_HEADLESS_WARDEN_ENCOUNTER',async()=>{
    await atSite('watch');
    await page.keyboard.press('KeyE');
    await until(()=>window.__PHASER_GAME__.scene.getScene('GameScene').lastVigil.inspect().appearance?.phase==='recognition',null,13000);
    await page.screenshot({path:path.join(out,'first-mounted-recognition.png')});
    await has('wdn05_sighting');
    await sleep(550);
  });
  const sight=await saveCheck('after first sighting');
  await snapshot('sighting committed');
  await fixtureNear(...byId.trail1.slice(1,4));
  await record('06_LAST_VIGIL_ARENA_APPROACH',async()=>{
    for(const id of ['trail1','trail2','trail3']){
      await atSite(id);
      await page.keyboard.press('KeyE');
      await has('wdn05_'+id);
    }
    await saveCheck('before final conversation');
    await atSite('arena');
    await page.keyboard.press('KeyE');
    await dialogue('wdn05_final');
    await choose(1);
    await dialogue('wdn05_final_hold');
    await finish();
    await has('wdn05_ready');
    const depth=await P(()=>{
      const g=window.__PHASER_GAME__.scene.getScene('GameScene');
      const floor=g.children.list.find(item=>item.texture?.key==='char006.wdn.vigil-courtyard');
      const rider=g.children.list.find(item=>item.type==='Container'&&item.list?.some(child=>child.texture?.key?.startsWith('char006.wdn.atlas.')));
      return {floor:floor?.depth,rider:rider?.depth,player:g.player.depth};
    });
    assert.ok(depth.floor<depth.player&&depth.floor<depth.rider,'Courtyard draw order');
    log.push({name:'Courtyard draw order',depth});
    await page.screenshot({path:path.join(out,'vigil-arena-ready.png')});
    await sleep(500);
  });
  await saveCheck('after chapter V');
  await page.keyboard.press('Escape');
  await sleep(450);
  await page.mouse.click(640,168);
  await sleep(500);
  const manual=await P(({key,localKey})=>[localStorage.getItem(key),localStorage.getItem(localKey)].filter(Boolean).map(JSON.parse),{key,localKey});
  assert.ok(manual.some(save=>save.saveSchemaVersion===3&&save.flags?.includes('wdn05_ready')),'Manual Save through Pause Menu');
  log.push({type:'Natural Gameplay',action:'Pause Menu manual Save then Main Menu Continue'});
  await page.reload();
  await load(null);
  await record('07_QUEST_SAVE_CONTINUE',async()=>{
    await has('wdn05_ready');
    await page.keyboard.press('KeyJ');
    await sleep(850);
    await page.screenshot({path:path.join(out,'journal-chapter-V.png')});
    await page.keyboard.press('KeyJ');
    await sleep(800);
  });
  const end=await snapshot('final continue');
  assert.equal(end.main,old.main);
  assert.deepEqual(end.quest.map(t=>t.done),[true,true,true,true,true,false]);
  assert.equal(end.journal.length,5);
  assert.ok(end.holder.appearance?.actor?.form==='mounted'||end.holder.appearance?.phase==='loading');
  assert.deepEqual(failures,[]);
  }
}finally{
  fs.writeFileSync(path.join(out,'QUESTLINE_QA.json'),JSON.stringify({type:'QA Fixture; physical gameplay input from old DEV04-derived save',log,captures,failures,assetRequests:requests},null,2)+'\n');
  const raw=page.video();
  await context.close();
  if(raw)await raw.saveAs(path.join(out,'08_FULL_QUESTLINE_CHAPTER_I_TO_V.webm'));
  await browser.close();
  await server.close();
}
