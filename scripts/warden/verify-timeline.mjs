import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';

const result=await build({entryPoints:['src/entities/warden/Timeline.ts'],bundle:true,write:false,format:'esm'});
const {Timeline}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
let runCount=0;
for(const clip of data.clips){
  function run(fps){
    const clock=new Timeline(clip);
    const events=clock.enter();
    assert.equal(clock.enter().length,0);
    const dt=1000/fps;
    for(let elapsed=0;elapsed<clip.durationMs-1e-6;elapsed+=dt)events.push(...clock.advance(Math.min(dt,clip.durationMs-elapsed)));
    return events.map(event=>[event.index,event.name]);
  }
  assert.deepEqual(run(30),run(60),clip.id);
  const jump=new Timeline(clip);
  const events=[...jump.enter(),...jump.advance(clip.durationMs)];
  assert.deepEqual(events.map(event=>[event.index,event.name]),run(60),clip.id+' skip');
  if(!clip.loop){
    assert.equal(events.filter(event=>event.name==='completion').length,1,clip.id);
    assert.equal(jump.advance(600).length,0,clip.id);
    const stopped=new Timeline(clip);
    assert.equal(stopped.interrupt().length,1,clip.id);
    assert.equal(stopped.interrupt().length,0,clip.id);
  }
  runCount++;
}
console.log('Timeline validation '+runCount+' clips at 30/60 FPS, skip, entry/interrupt idempotence');
