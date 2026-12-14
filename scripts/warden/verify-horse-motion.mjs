import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';
const compiled=await build({entryPoints:['src/entities/warden/WardenData.ts'],bundle:true,write:false,format:'esm'});
const {Animations}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
const read=name=>JSON.parse(fs.readFileSync('public/assets/char006/'+name+'.json','utf8'));
const base=read('art/RUNTIME_METADATA'),corrections=read('stance/horse');
const runtime=new Animations(structuredClone(base),corrections);
const sprites=corrections.pages.map(name=>read(name).frames);
const touched=new Set(),regions=new Set();
let rears=0,turns=0,gallops=0,landings=0;
for(const clip of base.clips){
  const live=runtime.manifest.clips.find(c=>c.id===clip.id);
  for(const [i,before] of clip.entries.entries()){
    const after=live.entries[i],fix=corrections.frames[before.id];
    if(!fix)assert.deepEqual(after,before);
    else{
      assert.notEqual(clip.form,'dismounted');
      touched.add(before.id);
      const {layers,anchors,...rest}=after;
      assert.deepEqual({...rest,layers:before.layers,anchors:before.anchors},before);
      for(const name of Object.keys(anchors))
        if(!['hoof','mane','tail'].includes(name))assert.deepEqual(anchors[name],before.anchors[name]);
      for(const [name,piece] of Object.entries(layers)){
        if(!(name in fix.layers)){assert.deepEqual(piece,before.layers[name]);continue;}
        assert.ok(['HorseTail','HorseBody','FarLimbs','HorseNearLegs','HorseSoulfire'].includes(name));
        if(!piece)continue;
        const page=corrections.textures[piece.handle];
        assert.ok(sprites[page][piece.handle]);
        assert.ok(runtime.atlasPages(live).includes(page+base.pages.length));
        regions.add(piece.handle);
      }
      if(clip.action==='turn'){
        assert.deepEqual(anchors.hoof,before.anchors.hoof);
        turns++;
      }else if(clip.action==='gallop')gallops++;
      else if(clip.action==='dismount'){
        assert.deepEqual(Object.keys(fix.layers),['FarLimbs']);
        assert.deepEqual(anchors,before.anchors);
        assert.ok(anchors.foot.length===2&&anchors.foot.every(pin=>pin.planted));
        landings++;
      }else assert.ok(['walk','trot','rear','stop'].includes(clip.action));
    }
    if(clip.action==='rear'&&i===8){
      const front={East:[2,3],West:[0,2],North:[2,3],South:[0,1]}[clip.direction];
      for(const [n,pin] of after.anchors.hoof.entries()){
        assert.equal(pin.planted,!front.includes(n),after.id+' hoof '+n);
        if(pin.planted)assert.equal(pin.point[1],pin.groundY);
        else assert.ok(pin.groundY-pin.point[1]>=20);
      }
      rears++;
    }
  }
}
assert.equal(regions.size,Object.keys(corrections.textures).length);
assert.equal(touched.size,Object.keys(corrections.frames).length);
assert.deepEqual([rears,turns,gallops,landings],[8,176,112,32]);
console.log({corrected:touched.size,regions:regions.size,rears,turns,gallops,landings});
