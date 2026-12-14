import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=file=>JSON.parse(fs.readFileSync(file));
const zone=read('src/data/forgottenSanctum.json');
const map=read('public/'+zone.mapDirectory+'/forgotten_sanctum.tmj');
const layer=name=>map.layers.find(l=>l.name===name);
const overlay=layer('Vigil necropolis');
const tiles=map.tilesets.find(set=>set.image==='vigil-necropolis.png');
assert(zone.images.includes(tiles.image) && overlay.visible);
assert.equal(new Set(overlay.data.filter(Boolean)).size,tiles.tilecount);
const boxes=layer('Static Collision').objects;
const clear=(x,y,w,h)=>!boxes.some(b=>x<b.x+b.width&&x+w>b.x&&y<b.y+b.height&&y+h>b.y);
const markers=layer('Sanctum Landmarks').objects;
const arena=markers.find(m=>m.name==='arena_bounds');
assert(clear(arena.x,arena.y,arena.width,arena.height),'Obstacle in duel space');
for(const o of markers.filter(o=>['arena','boss_spawn','refuge','handoff','recognition','trail3','ruins'].includes(o.name))){
  assert(clear(o.x-10,o.y-10,20,20),o.name);
}
assert(clear(1515,951,155,164),'Southern gate blocked');
const effects=layer('Sanctum Effects').objects;
assert.equal(effects.filter(e=>e.name==='votive').length,9);
assert.equal(effects.filter(e=>e.name==='grave_mist').length,6);
console.log('Clear arena and south entrance, markers reachable, 9 fire lights and 6 mist patches.');
