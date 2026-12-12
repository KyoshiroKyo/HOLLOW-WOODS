import { createHash } from 'node:crypto';
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [, , handoverDir, outputDir] = process.argv;
if (!handoverDir || !outputDir) throw Error('Usage: prepare-assets.mjs WDN_03B_R1 OUTPUT_ASSET_DIR');
const root=resolve(handoverDir), out=resolve(outputDir);
const sha=data=>createHash('sha256').update(data).digest('hex');
const json=file=>JSON.parse(readFileSync(join(root,file),'utf8'));
const prior=new Map(readFileSync(join(root,'SHA256SUMS.txt'),'utf8').trim().split(/\r?\n/).map(line=>[line.slice(66),line.slice(0,64)]));
const files=[];
function preserve(source,destination=source){
  const from=join(root,source),to=join(out,destination);
  const bytes=readFileSync(from),hash=sha(bytes);
  if(prior.get(source)!==hash)throw Error('WDN-03B-R1 source changed: '+source);
  mkdirSync(resolve(to,'..'),{recursive:true});
  copyFileSync(from,to);
  files.push({file:destination,source,sha256:hash,bytes:bytes.length});
}
const old=json('art/ANIMATION_METADATA.json');
const anchors=json('art/ANCHOR_MANIFEST.json');
if(old.pages.length!==85||old.clips.length!==176||old.clips.reduce((n,c)=>n+c.frames,0)!==2592||anchors.clips.length!==176) {
  throw Error('WDN-03B-R1 inventory mismatch');
}
const known=new Map();
for(const [index,page] of old.pages.entries()){
  const atlas=json(page+'.json');
  for(const [key,item] of Object.entries(atlas.frames)){
    const {x,y,w,h}=item.frame;
    if(known.has(key)||x<0||y<0||w<1||h<1||x+w>768||y+h>768)throw Error('Invalid atlas frame '+key);
    known.set(key,index);
  }
  preserve(page+'.png');
  preserve(page+'.json');
}
const used=new Set();
for(const clip of old.clips){
  for(const frame of clip.entries){
    for(const piece of Object.values(frame.layers).filter(Boolean)){
      if(known.get(piece.handle)!==old.textures[piece.handle]?.page||!known.has(piece.handle))throw Error('Invalid layer '+piece.handle);
      used.add(piece.handle);
    }
  }
}
for(const file of ['ANIMATION_METADATA.json','ANCHOR_MANIFEST.json'])preserve('art/'+file);
for(const file of ['warden-training.tmj','warden-training.png','TX Tileset Grass.png','TX Tileset Stone Ground.png','TX Tileset Wall.png']){
  preserve('art/tiled/'+file);
}
preserve('art/basis/meliodas_West.png');
const runtime={authority:old.authority,revision:old.revision,defaultScale:old.defaultScale,size:old.size,
  pages:old.pages,layers:old.layers,textures:Object.fromEntries([...used].map(key=>[key,{page:old.textures[key].page}])),
  clips:old.clips.map(({id,form,direction,action,to,frames,fps,loop,durationMs,entries})=>({
    id,form,direction,action,to,frames,fps,loop,durationMs,
    entries:entries.map(({id,tMs,anchors,ownership,markers,layers,artAngle})=>({id,tMs,anchors,ownership,markers,layers,artAngle})),
  }))};
const payload=JSON.stringify(runtime);
writeFileSync(join(out,'art/RUNTIME_METADATA.json'),payload);
files.push({file:'art/RUNTIME_METADATA.json',source:'projection of art/ANIMATION_METADATA.json',sha256:sha(payload),bytes:Buffer.byteLength(payload)});
const pageSets=Object.fromEntries(['mounted','dismounted','warhorse'].map(form=>[
  form,[...new Set(runtime.clips.filter(c=>c.form===form).flatMap(c=>c.entries.flatMap(f=>Object.values(f.layers)
    .filter(Boolean).map(piece=>runtime.textures[piece.handle].page))))].sort((a,b)=>a-b),
]));
writeFileSync(join(out,'RUNTIME_ASSETS.json'),JSON.stringify({characterId:'CHAR-006',baseline:'7e4ce26',
  provenance:'WDN-03B-R1 V3.2 Original; distribution rights unverified',
  files, pages:old.pages.length,usedTextures:used.size,pageSets,
  loading:'Load metadata on preview entry; acquire distinct atlas pages per requested clip; never add assets to DEV04 public folder'},null,2)+'\n');
console.log(files.length+' verified/generated runtime files; '+used.size+' referenced atlas frames');
