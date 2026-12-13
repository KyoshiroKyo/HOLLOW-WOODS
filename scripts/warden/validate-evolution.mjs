import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
const read=f=>JSON.parse(fs.readFileSync(f));
const active=[...read('src/data/tiledWorldMaps.json'),read('src/data/forgottenSanctum.json')];
const zones=read('src/data/zones.json').zones;
assert.equal(active.length,13);
const drafts=zones.filter(z=>!active.some(m=>m.id===z.id)).map(z=>z.id);
assert.deepEqual(drafts.sort(),['abyssal_chasm','drowned_mire_depths','sunken_crypt_ruins','veil_origin_cavern','whispering_grove_sanctum']);
for(const m of active){
 const dir='public/'+(m.mapDirectory||'assets/maps/world-reforge');
 const t=read(dir+'/'+m.id+'.tmj');
 const sets=t.tilesets;
 for(let i=0;i<sets.length;i++){
  const set=sets[i];
  assert(set.firstgid+set.tilecount<=(sets[i+1]?.firstgid??Infinity),m.id+' / '+set.name);
  for(const tile of set.tiles??[set]){
   assert(m.images.includes(tile.image),tile.image);
   assert(fs.existsSync(path.resolve(dir,tile.image)),tile.image);
  }
 }
 const ids=new Set(),collision=new Set();
 for(const l of t.layers){
  if(l.data)assert.equal(l.data.length,t.width*t.height);
  for(const o of l.objects??[]){
   assert(!ids.has(o.id),m.id+' object '+o.id);
   ids.add(o.id);
   if(l.name==='Static Collision'){
    const box=[o.x,o.y,o.width,o.height].join('/');
    assert(!collision.has(box),box);collision.add(box);
   }
   if(!o.gid)continue;
   const set=sets.filter(s=>s.firstgid<=o.gid).at(-1);
   assert(set?.tiles?.some(k=>k.id===o.gid-set.firstgid),o.name);
  }
 }
 console.log(m.id,ids.size,collision.size);
}
const b=read('src/data/headlessWardenBattle.json');
assert.equal(b.hp,2400);assert.equal(b.phaseThresholdRatio,.5);
console.log('13 Tiled maps, 5 drafts excluded. Warden 2400 / 1200.');
