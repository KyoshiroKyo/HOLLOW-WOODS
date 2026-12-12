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
const map=read(assetRoot+'arena/last-vigil-arena.tmj');
const locked=['abyssal_chasm','drowned_mire_depths','whispering_grove_sanctum','sunken_crypt_ruins','veil_origin_cavern'];
const region=new Map(zones.zones.map(z=>[z.id,z]));
assert.ok(![...lore.questLog,...lore.sideQuestLog].some(q=>q.id===quest.quest.id),'Quest ID overlaps legacy lore');
assert.deepEqual(quest.quest.tasks.map(task=>task.id),['t1','t2','t3','t4','t5','t6','t7','t8']);
const battle=read('src/data/headlessWardenBattle.json');
const cinematic=read('src/data/headlessWardenCinematic.json');
assert.equal(battle.id,'CHAR-006');
assert.ok(battle.hp>0&&battle.phaseThresholdRatio>battle.ascensionRatio&&battle.phaseThresholdRatio<1);
assert.equal(battle.arena.width,map.width*map.tilewidth);
assert.equal(battle.arena.height,map.height*map.tileheight);
assert.equal(battle.arena.x,map.properties.find(prop=>prop.name==='worldX').value);
assert.equal(battle.arena.y,map.properties.find(prop=>prop.name==='worldY').value);
assert.deepEqual(quest.arena,{x:battle.arena.x,y:battle.arena.y,width:battle.arena.width,height:battle.arena.height});
const points=new Map(map.layers.flatMap(layer=>layer.objects??[]).map(object=>[object.type,object]));
for(const [marker,coordinate] of Object.entries({entry:quest.sites.find(s=>s[0]==='arena').slice(2,4),
  mounted:battle.arena.spawn,handoff:battle.arena.handoff,warhorse_refuge:battle.arena.horseRefuge,recognition:battle.arena.recognition})){
  const point=points.get(marker);
  assert.deepEqual(coordinate,[battle.arena.x+point.x,battle.arena.y+point.y],marker);
}
assert.ok(points.get('escape').y>battle.arena.height);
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
for(const tiles of map.tilesets)assert.ok(fs.existsSync(path.join(root,assetRoot,'arena',tiles.image)),tiles.image);
console.log('Quest ID unique; ' + quest.sites.length + ' sites in active regions; ' + Object.keys(lines).length +
  ' dialogue nodes; 176 clips; '+m.original.length+' imported asset hashes; Tiled materials present.');
