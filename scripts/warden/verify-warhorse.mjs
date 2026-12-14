// Run in SOURCE with node scripts/warden/verify-warhorse.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Exercise the production controller and Tiled sweeps without a browser.
// Rendering, authored gait, dialogue and saves are covered by the runtime playthrough.
const bundle=await build({
  stdin:{contents:`
    export * from './src/entities/warden/WarhorseCombat';
    export * from './src/entities/warden/WarhorseMoves';
    export * from './src/entities/warden/WardenArenaNavigation';
  `,resolveDir:process.cwd()},
  bundle:true,write:false,format:'esm',
  plugins:[{name:'no-renderer',setup(b){
    b.onResolve({filter:/^(\.\/Soulfire|\.\.\/\.\.\/config\/Constants|phaser)$/},args=>({path:args.path,namespace:'fake'}));
    b.onLoad({filter:/.*/,namespace:'fake'},()=>({contents:`
      export const SPRITE_WANDERING_SHADE='ghost';
      export class Soulfire {
        clear(){} begin(){} ring(){} seal(){} ray(){} orb(){} fan(){} jet(){} destroy(){}
      }`}));
  }}],
});
const {WarhorseCombat,ArenaNavigation,moves,chooseHorseMove,inFan,swept}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const bounds={x:-400,y:-400,width:800,height:800};
const nav=new ArenaNavigation(bounds,[]);
const wall=new ArenaNavigation(bounds,[{x:40,y:-120,width:12,height:240}]);
const idle={player:[90,0],velocity:[0,0],rider:[130,15],riderBusy:false,riderExposed:false};
function setup(arena=nav){
  const events=[],hits=[];
  const image=new Proxy({},{get:()=>()=>image});
  const body={point:[0,0],facing:'East',canAct:true,combatSource:image,act(){},prepare(){},interrupt(){},
    setLift(y){this.lift=y;},
    update(dt,i){
      if(i.travel)this.point=arena.move(this.point,i.travel,Math.min(i.maxStep,dt*.335),'warhorse');
    }};
  const c=new WarhorseCombat({add:{image:()=>image}},body,arena,{
    trace:e=>events.push(e),hoof(){},hit:k=>hits.push(k),
  });
  return {body,c,events,hits};
}
for(const [kind,spec] of Object.entries(moves)){
  for(const fps of [15,30,60,120]){
    for(const dodge of [false,true]){
      const {c,hits,body}=setup();
      const aim=kind==='stomp'?[35,0]:idle.player;
      c.start(kind,[1,0],160,aim);
      const dt=Math.min(55,1000/fps);
      let jumped=false;
      for(let i=0;c.attacking&&i<fps*4;i++){
        c.update(dt,{...idle,player:dodge?[-140,120]:aim});
        jumped ||= body.lift>30;
        if(c.now<spec.warn)assert.equal(hits.length,0);
      }
      assert.equal(c.attacking,false,kind);
      assert.equal(jumped,kind==='stomp');
      assert.deepEqual(hits,dodge?[]:[kind],kind+' @ '+fps);
      c.destroy();
    }
  }
}
const d={gap:110,flanked:true,pressured:false,running:true,circling:false,lane:180,now:100,used:{}};
assert.equal(chooseHorseMove(d),'ram');
assert.notEqual(chooseHorseMove({...d,lane:25}),'ram');
assert.notEqual(chooseHorseMove({...d,used:{ram:0}}),'ram');
assert.equal(chooseHorseMove({...d,gap:40,pressured:true}),'stomp');
assert.equal(inFan([65,0],[0,0],[1,0]),true);
assert.equal(inFan([0,65],[0,0],[1,0]),false);
assert.ok(swept([10,0],[0,0],[21,0],1));
const blocked=setup(wall);
blocked.c.start('bolt',[1,0],150,idle.player);
for(let i=0;i<25;i++)blocked.c.update(50,idle);
assert.deepEqual(blocked.hits,[]);
const {c,hits,events}=setup();
for(let i=0;i<50;i++)c.update(50,{...idle,riderBusy:true});
assert.equal(c.attacking,false);
c.update(50,idle);
assert.ok(c.attacking);
assert.equal(c.status.hp,800);
c.hurt(800);
for(let i=0;i<80;i++)c.update(50,idle);
assert.equal(c.status.hp,0);
assert.equal(c.attacking,false);
assert.deepEqual(hits,[]);
assert.equal(events.filter(e=>e==='horse_defeated').length,1);
for(const kind of ['shades','bolt','breath']){
  const q=setup();
  q.c.start(kind,[1,0],125,idle.player);
  q.c.interrupt();
  assert.equal(q.c.attacking,false);
  assert.ok(q.events.includes('horse_lantern_interrupt'));
}
console.log('Warhorse OK. 5 moves at 15/30/60/120 FPS, hits, dodges, cooldowns, blocked lane, cover, interruptions and defeat.');
