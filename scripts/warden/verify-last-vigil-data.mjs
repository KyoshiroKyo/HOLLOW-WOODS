import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const root=process.argv[2]??'.';
const read=(file)=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
const quest=read('src/data/lastVigil.json');
const lines=read('src/data/lastVigilDialogues.json');
const lore=read('src/data/lore.json');
const zones=read('src/data/zones.json');
const runtime=read('public/assets/char006/art/RUNTIME_METADATA.json');
const assetRoot='public/assets/char006/';
const m=read(assetRoot+'RUNTIME_ASSETS.json');
const mapRoot='public/assets/maps/forgotten-sanctum/';
const map=read(mapRoot+'forgotten_sanctum.tmj');
const locked=['abyssal_chasm','drowned_mire_depths','whispering_grove_sanctum','sunken_crypt_ruins','veil_origin_cavern'];
const region=new Map(zones.zones.map(z=>[z.id,z]));
assert.ok(![...lore.questLog,...lore.sideQuestLog].some(q=>q.id===quest.quest.id),'Quest ID overlaps legacy lore');
assert.deepEqual(quest.quest.tasks.map(task=>task.id),['t1','t2','t3','t4','t5','t6','t7','t8']);
const battle=read('src/data/headlessWardenBattle.json');
const cinematic=read('src/data/headlessWardenCinematic.json');
assert.equal(battle.id,'CHAR-006');
assert.ok(battle.hp>0&&battle.phaseThresholdRatio>battle.ascensionRatio&&battle.phaseThresholdRatio<1);
const bounds=region.get('forgotten_sanctum').bounds;
assert.equal(bounds.width,map.width*map.tilewidth);
assert.equal(bounds.height,map.height*map.tileheight);
assert.equal(bounds.x,map.properties.find(prop=>prop.name==='worldX').value);
assert.equal(bounds.y,map.properties.find(prop=>prop.name==='worldY').value);
assert.deepEqual(quest.arena,{x:battle.arena.x,y:battle.arena.y,width:battle.arena.width,height:battle.arena.height});
const points=new Map(map.layers.find(layer=>layer.name==="Sanctum Landmarks").objects.map(object=>[object.name,object]));
for(const [marker,coordinate] of Object.entries({arena:quest.sites.find(s=>s[0]==='arena').slice(2,4),
  boss_spawn:battle.arena.spawn,handoff:battle.arena.handoff,refuge:battle.arena.horseRefuge,recognition:battle.arena.recognition})){
  const point=points.get(marker);
  assert.deepEqual(coordinate,[bounds.x+point.x,bounds.y+point.y],marker);
}
assert.equal(points.get('arena_bounds').width,battle.arena.width);
assert.equal(region.get('forgotten_sanctum').transitions[0].toZone,'sub_whispering_clearing');
assert.ok(!/Meliodas|Blackwood|Hắc Lang/i.test(JSON.stringify(cinematic)),'Boss dialogue identity leakage');
for(const [id,move] of Object.entries(battle.moves)){
  assert.ok(move.warn>0&&move.recovery>0&&move.range>0&&move.active>0&&move.hp>0,id);
  assert.ok(runtime.clips.some(clip=>clip.action===move.action),id+' animation');
}
assert.equal(new Set(quest.sites.map(site=>site[0])).size,quest.sites.length);
for(const [id,zone,x,y] of quest.sites){
  const area=region.get(zone)?.bounds;
  assert.ok(area&&x>area.x&&y>area.y&&x<area.x+area.width&&y<area.y+area.height,id+' outside region');
  assert.ok(!locked.includes(zone),id+' in DRAFT');
}
for(const [id,line] of Object.entries(lines)){
  for(const choice of line.choices??[])if(choice.nextDialogueKey)assert.ok(lines[choice.nextDialogueKey],id);
  assert.ok(!line.rewardItem&&!line.nextQuestId&&!line.opensEastGate,id);
  assert.ok(!/Meliodas|Blackwood|Hắc Lang/i.test([line.speaker,...line.lines].join(' ')),id+' identity leakage');
}
assert.equal(runtime.clips.length,176);
assert.equal(runtime.pages.length,85);
assert.equal(runtime.clips.reduce((n,c)=>n+c.frames,0),2592);
for(const file of m.original){
  const bytes=fs.readFileSync(path.join(root,assetRoot,file.file));
  const hash=value=>createHash('sha256').update(value).digest('hex');
  const digest=hash(bytes);
  // Windows Git may check text out with CRLF. Binary images are always exact.
  const lineNormalized=/[.]json$/i.test(file.file)?hash(bytes.toString('utf8').replace(/\r\n/g,'\n')):digest;
  assert.ok(digest===file.sha256||lineNormalized===file.sha256,file.file+' hash differs');
}
for(const image of map.tilesets.flatMap(tiles=>tiles.image?[tiles.image]:tiles.tiles.map(tile=>tile.image)))assert.ok(fs.existsSync(path.join(root,mapRoot,image)),image);
console.log('Quest ID unique; ' + quest.sites.length + ' sites in active regions; ' + Object.keys(lines).length +
  ' dialogue nodes; 176 clips; '+m.original.length+' imported asset hashes; Tiled materials present.');
