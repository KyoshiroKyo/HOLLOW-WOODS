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

// Validate the offline editor project as well as the maps that Phaser registers.
const project = 'reference/tiled/world-reforge';
const world = read(path.join(project, 'HOLLOW_WOODS.world'));
assert.equal(world.maps.length, zones.length);
assert.equal(new Set(world.maps.map(m => m.fileName)).size, zones.length);
assert.deepEqual(zones.filter(z => z.status === 'pending_construction').map(z => z.id).sort(), drafts);
const { PNG } = await import('pngjs');
for (const part of world.maps) {
  const file = path.resolve(project, part.fileName);
  const id = path.basename(file, '.tmj');
  const zone = zones.find(z => z.id === id);
  assert(zone, id);
  const map = read(file);
  const layers = map.layers.filter(l => l.visible && l.type === 'tilelayer');
  assert.equal(layers[0].name, 'Ground', id);
  assert.equal(layers[0].opacity, 1);
  assert.equal(layers[0].data.includes(0), false, id);
  assert.equal(map.width, Math.ceil(part.width / map.tilewidth), id);
  assert.equal(map.height, Math.ceil(part.height / map.tileheight), id);
  for (const l of layers) {
    assert.equal(l.data.length, map.width * map.height);
    for (const raw of l.data) {
      if (!raw) continue;
      const gid = raw & 0x0fffffff;
      const matches = map.tilesets.filter(s => s.image && gid >= s.firstgid && gid < s.firstgid + s.tilecount);
      assert.equal(matches.length, 1, id + ' invalid tile ' + gid);
    }
  }
  for (const set of map.tilesets) {
    for (const tile of set.tiles ?? [set]) {
      const image = path.resolve(path.dirname(file), tile.image);
      assert(fs.existsSync(image), image);
      if (!set.image) continue;
      const png = PNG.sync.read(fs.readFileSync(image));
      assert.equal(png.width, set.imagewidth);
      assert.equal(png.height, set.imageheight);
      if (set.firstgid === layers[0].data[0]) {
        let transparent = 0;
        for (let p = 3; p < png.data.length; p += 4) if (png.data[p] < 255) transparent++;
        assert.equal(transparent, 0, id + ' non-opaque ground pixels');
      }
    }
  }
  if (id === 'silent_mire') {
    const wall = zone.colliders.find(c => c.id === 'sm_bound_left_bridge_top');
    const rect = map.layers.find(l => l.name === 'Static Collision').objects.find(o => o.name === wall.id);
    assert.equal(wall.x, rect.x + part.x);
    assert.equal(wall.width, rect.width);
    const exit = zone.transitions.find(t => t.id === 'to_outer_woods_via_shortcut').triggerRect;
    // The player has an 18px body. Its centre must reach the portal before contact.
    assert(wall.x + wall.width + 9 <= exit.x + exit.width);
  }
}
console.log('18 Tiled files, opaque ground sheets, GID ranges, draft status and trunk clearance verified.');
