// From SOURCE, run node scripts/warden/verify-tactics.mjs.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out=await build({entryPoints:['src/entities/warden/WardenTactics.ts'],bundle:true,write:false,format:'esm'});
const { WardenTactics,ArmorPressure }=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const point=[0,0];
const mind=new WardenTactics();
for(let t=0;t<400;t+=16)mind.observe(t,'guard',point,false);
assert.equal(mind.habit,'neutral','one held stance was counted multiple times');
for(const t of [1250,2500]){
  mind.observe(t-20,'free',point,false);
  mind.observe(t,'guard',point,false);
}
mind.observe(2670,'guard',point,false);
assert.equal(mind.habit,'neutral');
mind.observe(2700,'guard',point,false);
assert.equal(mind.habit,'defend');
assert.ok(mind.wantsBreak(2700,54,5,false));
assert.ok(!mind.wantsBreak(2700,81,5,false));
const first=mind.plan(2700,'swordIII',false,true,false);
assert.ok(first.armor&&first.breaker&&!first.fake);
assert.ok(!mind.wantsBreak(3000,45,5,false));
mind.parried(3050);mind.parried(4800);
mind.observe(5000,'free',point,false);
assert.equal(mind.habit,'parry');
assert.ok(mind.plan(5000,'swordI',false,false,false).fake);
assert.ok(mind.plan(6700,'swordII',false,false,false).delay>=210);
mind.observe(14100,'free',point,false);
assert.equal(mind.habit,'neutral');
for(let i=0;i<3;i++){
  const t=15000+i*910;
  mind.observe(t,'roll',point,true);
  mind.observe(t+391,'free',[70,0],false);
}
assert.equal(mind.habit,'roll');
assert.ok(mind.early(17300));
assert.deepEqual(mind.trap(17300,false,false),[1,0]);
assert.equal(mind.trap(18600,false,true),undefined);
assert.ok(['rift','wisp'].includes(mind.follow(17300,'swordI',false,102,false)));
assert.equal(mind.follow(17400,'swordI',false,22,false),undefined);
for(let i=0;i<4;i++)mind.swing(30000+i*450,42);
mind.observe(31700,'free',point,false);
assert.equal(mind.habit,'rush');
assert.ok(mind.plan(31800,'cross',false,false,false).armor);
assert.equal(mind.follow(31800,'cross',false,170,true),undefined);
const pressure=new ArmorPressure();
assert.ok(!pressure.add(0,50));
assert.ok(pressure.add(1250,50));
pressure.reset();
assert.ok(!pressure.add(2200,65));
assert.ok(!pressure.add(4600,50));
console.log('Adaptive tactics OK. Reaction delay, stance edges, fading memory, parry, dodge routes, traps, rush, cooldowns and armor.');
