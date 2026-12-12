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
assert.equal(quest.quest.tasks.length,6);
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
  assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256,file.file);
}
for(const tiles of map.tilesets)assert.ok(fs.existsSync(path.join(root,assetRoot,'arena',tiles.image)),tiles.image);
console.log('Quest ID unique; ' + quest.sites.length + ' sites in active regions; ' + Object.keys(lines).length +
  ' dialogue nodes; 176 clips; '+m.original.length+' imported asset hashes; Tiled materials present.');
