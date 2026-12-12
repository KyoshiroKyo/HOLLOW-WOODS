'use strict';
// Render the editable WDN-05 courtyard from its existing Tiled materials.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {PNG}=require('pngjs');
const dir=path.resolve(process.argv[2]??'public/assets/char006/arena');
const map=JSON.parse(fs.readFileSync(path.join(dir,'last-vigil-arena.tmj'),'utf8'));
const halfEdge=4;
const {width,height,tilewidth:tw,tileheight:th}=map;
const floor=map.layers.find(layer=>layer.type==='tilelayer');
if(!floor||tw!==32||th!==32)throw Error('Unsupported WDN-05 courtyard layer');
const atlas=new Map(map.tilesets.map(set=>[set.firstgid,PNG.sync.read(fs.readFileSync(path.join(dir,set.image)))]));
const image=new PNG({width:width*tw,height:height*th});
function gid(x,y){
  return x>=0&&y>=0&&x<width&&y<height?floor.data[y*width+x]:0;
}
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const id=gid(x,y);
  if(!id)continue;
  const tile=atlas.get(id);
  if(!tile)throw Error('Missing Tiled material '+id);
  PNG.bitblt(tile,image,0,0,tw,th,x*tw,y*th);
  const tone=id===400?.89+((x*13+y*7)%5)*.025:.85;
  for(let py=0;py<th;py++)for(let px=0;px<tw;px++){
    const p=((y*th+py)*image.width+x*tw+px)*4;
    for(let c=0;c<3;c++)image.data[p+c]=Math.round(image.data[p+c]*tone);
    const exposed=(px<halfEdge&&!gid(x-1,y))||(px>=tw-halfEdge&&!gid(x+1,y))||
      (py<halfEdge&&!gid(x,y-1))||(py>=th-halfEdge&&!gid(x,y+1));
    if(exposed&&(px*9+py*7+x*3+y)%7<3)image.data[p+3]=0;
  }
}
const png=PNG.sync.write(image);
fs.writeFileSync(path.join(dir,'last-vigil-arena.png'),png);
const manifestPath=path.resolve(dir,'../RUNTIME_ASSETS.json');
const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
manifest.engineeredCourtyard.sha256=crypto.createHash('sha256').update(png).digest('hex');
fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
