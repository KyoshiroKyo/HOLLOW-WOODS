import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';

const bundle=await build({entryPoints:['src/entities/warden/WardenPosture.ts'],bundle:true,write:false,format:'esm'});
const {posture}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const read=f=>JSON.parse(fs.readFileSync('public/assets/char006/'+f));
const {clips}=read('art/RUNTIME_METADATA.json');
const {frames}=read('stance/poses.json');
const used=new Set();
function check(key){
  assert.ok(frames[key],'Missing pose '+key);
  used.add(key);
}
let poses=0,turns=0,standing=0,grounded=0;
const fixed=new Set(['guard','swordAttack','swordAttackII','swordAttackIII','hurt','stagger',
  'soulRecognition','swordManifest','soulDormant','soulAwakening','soulFading']);
for(const clip of clips){
  for(const frame of clip.entries){
    const p=posture(clip,frame);
    if(clip.form==='warhorse'){
      assert.equal(p,undefined);
      continue;
    }
    if(clip.action==='idle'){
      assert.equal(p.pose,clip.form+clip.direction);
      assert.deepEqual(p.origin,clip.form==='mounted'?[-80,-147]:[-64,-118]);
      standing++;
    }
    if(clip.action==='turn'){
      assert.ok(p.crown&&p.crown.every(Number.isFinite));
      assert.ok(p.pivot||p.full);
      if(frame===clip.entries[0])assert.equal(p.pose,clip.form+clip.direction);
      if(frame===clip.entries.at(-1))assert.equal(p.pose,clip.form+clip.to);
      turns++;
    }
    if(clip.form==='dismounted'&&fixed.has(clip.action)){
      assert.equal(p?.planted,'stance'+clip.direction,frame.id);
      assert.ok(!p.full&&!p.pivot&&!p.boots&&p.legsBelow===undefined,frame.id);
      grounded++;
    }else if(clip.form==='dismounted'&&['kneeling','defeat'].includes(clip.action)){
      assert.equal(p?.planted,'stance'+clip.direction,frame.id);
      assert.ok(p.kneeDrop>=0&&p.kneeDrop<=24);
      if(frame===clip.entries[0])assert.ok(p.kneeDrop<=1);
    }else if(clip.action==='dodge'){
      assert.equal(p?.planted,'stance'+clip.direction,frame.id);
      assert.ok(p.spread>=0&&p.spread<=5);
      if(frame===clip.entries[0]||frame===clip.entries.at(-1))assert.equal(p.spread,0);
    }else if(clip.action==='dismount'&&frame.anchors.foot.length===2&&frame.anchors.foot.every(pin=>pin.planted)){
      const {riderRoot,ground}=frame.anchors;
      assert.deepEqual(p?.bootOffset,riderRoot.map((v,i)=>v-ground[i]),frame.id);
      assert.equal(p.planted,'stance'+clip.direction);
    }else assert.ok(!p?.planted,frame.id);
    if(!p)continue;
    if(p.pose)check(p.pose);
    if(p.planted)check(p.planted);
    if(p.boots){
      assert.equal(frame.anchors.foot.length,2);
      for(const i of [0,1])check(p.boots+i);
    }
    if(p.pose==='bridle')assert.equal(frame.ownership.riderRoot,'saddle');
    assert.ok(p.origin.every(Number.isFinite));
    poses++;
  }
}
assert.equal(used.size,Object.keys(frames).length);
assert.equal(turns,16*13);
assert.ok(standing>=8*12);
assert.equal(grounded,4*(12+16+18+20+10+14+16+14+12+18+16));
console.log({clips:clips.length,poses,turns,standing,grounded,textures:used.size});
