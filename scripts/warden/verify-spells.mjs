// Run with node scripts/warden/verify-spells.mjs. No Phaser scene or save required.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `export * from './src/entities/warden/WardenSpell.ts';
               export { ArenaNavigation } from './src/entities/warden/WardenArenaNavigation.ts';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm',
});
const { ArenaNavigation, planSpell, advanceSpell, advice } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const arena = new ArenaNavigation({x:-500,y:-500,width:1000,height:1000},[]);
const origin=[0,0], aim=[75,0];
// A direct hit and one viable dodge for every cue.
const cases = {
  veil:      [aim,[110,0]],
  march:     [[118,0],[118,30]],
  prison:    [aim,[14,0]],
  trident:   [aim,[75,20]],
  cross:     [aim,[98,22]],
  rift:      [aim,[75,24]],
  wisp:      [aim,[75,23]],
  resonance: [aim,[15,0]],
};
assert.deepEqual(Object.keys(cases).sort(),Object.keys(advice).sort());
for(const [kind,targets] of Object.entries(cases)){
  for(const fps of [15,30,60,120]){
    for(const [idx,target] of targets.entries()){
      const cast=planSpell(kind,origin,[1,0],aim,arena);
      let hits=0;
      for(let t=0;t<cast.duration+150;t+=1000/fps)if(advanceSpell(cast,t,target))hits++;
      assert.equal(hits>0,idx===0,kind+' @ '+fps+' FPS');
    }
  }
}
const wall=new ArenaNavigation(arena.bounds,[{x:100,y:-80,width:12,height:160}]);
for(const kind of ['wisp','march','rift','trident']){
  const cast=planSpell(kind,origin,[1,0],aim,wall);
  assert.equal(advanceSpell(cast,cast.duration,[160,0]),false,kind+' through wall');
}
console.log('8 spells: contact and evasion at 15/30/60/120 FPS. 4 blocked lanes checked.');
