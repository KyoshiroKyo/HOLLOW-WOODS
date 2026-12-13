// Run on the 433a06f input maps. Keep subsequent Tiled edits intact.
const fs=require('node:fs'),path=require('node:path'),{PNG}=require('pngjs'),hash=x=>require('crypto').createHash('sha256').update(x).digest('hex');
const json=f=>JSON.parse(fs.readFileSync(f)),save=(f,a)=>fs.writeFileSync(f,JSON.stringify(a,null,2)+'\n');
const tiled='reference/tiled/world-reforge/',art='public/assets/environment/',out=art+'vigil/',active='src/data/tiledWorldMaps.json',forgot='src/data/forgottenSanctum.json',maps=json(active),san=json(forgot),zones=json('src/data/zones.json').zones;
const packs=[['roguelike-rpg-pack','Sheet'],['roguelike-indoors','Indoor'],['roguelike-caves-dungeons','Dungeon']];
const credits=[];
const [r,i,d]=packs.map(([name,key])=>{
 const dir=tiled+'Kenney/'+name+'/',src=fs.readFileSync(dir+'roguelike'+key+'_transparent.png');
 if(!fs.readFileSync(dir+'License.txt','utf8').includes('CC0'))throw Error('license');
 credits.push({name,source:'https://kenney.nl/assets/'+name,author:'Kenney Vleugels'+(key==='Sheet'?' with Lynn Evers':''),downloaded:'2026-12-13',sha256:hash(src),license:'CC0',attribution:'not required',changes:'Selected 16px tiles, nearest 2x, dark fantasy palette grading and tile arrangements.'});
 return PNG.sync.read(src);
});
const kit={
 furnace:[r,13,0],fire:[r,14,0],anvil:[r,15,0],table:[r,17,0],hammer:[r,19,0],axe:[r,20,0],bucket:[r,23,0],coal:[r,12,0],hay:[r,26,2],rack:[i,19,17],candle:[i,19,0],books:[i,5,13],shelf:[i,7,14],tools:[r,54,23],cart:[r,48,15],timber:[r,47,24],fence:[r,47,23],
 pillar:[d,0,5],flute:[d,1,5],ruin:[d,3,5],plinth:[d,4,5],wall:[d,10,1],wallB:[d,9,1],corner:[d,8,0],brace:[d,12,2],beam:[d,13,2],braceR:[d,14,2],vault:[d,24,4],bars:[d,25,4],niche:[d,26,4],crack:[d,10,3],vine:[d,4,2],vineB:[d,6,2],boulder:[d,1,0],stal:[d,5,0],rubble:[d,13,15],torch:[d,13,17],ore:[d,15,14],shard:[d,11,13],brazier:[d,14,17],bones:[d,3,2],rock:[d,0,1],
 grave:[r,50,10],cross:[r,51,10],stone:[r,52,10],broken:[r,53,10],tomb:[r,50,11],gate:[r,36,0],red:[r,49,0],gold:[r,49,4],green:[r,49,6],steps:[r,29,4],lily:[r,1,8],lilac:[r,1,11],roses:[r,4,10],crop:[r,16,6],barrel:[r,24,0],crate:[r,28,0],urn:[r,30,0],book:[i,6,13],mat:[i,17,11],mould:[i,15,14],wood:[d,9,6],brick:[d,10,2],flag:[r,50,0],
};
const keys=Object.keys(kit),atlas=new PNG({width:320,height:32*Math.ceil(keys.length/10)});
keys.forEach((key,k)=>{
 const [src,u,v]=kit[key];
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const a=4*((17*v+(y>>1))*src.width+17*u+(x>>1)),b=4*((32*Math.floor(k/10)+y)*320+32*(k%10)+x);
  const light=['fire','furnace','torch','brazier','candle','red','gold'].includes(key);
  for(let j=0;j<3;j++)atlas.data[b+j]=Math.round(src.data[a+j]*(light?.87:[.43,.48,.5][j]));
  atlas.data[b+3]=src.data[a+3];
 }
});
const atlasData=PNG.sync.write(atlas);fs.writeFileSync(out+'architecture.png',atlasData);save(out+'ARCHITECTURE.json',{credits,sha256:hash(atlasData),keys});
// Terrain types. The lane network uses local world pixels, the kit uses Tiled grid coordinates.
const regions={
 fog_crossing:['Fen approach','26372d 425732 6c5535','r33 0,182 104,195 228,171 365,216 480,248|t16 211,177 290,122 374,89|w20 7,260 124,292 254,348 372,365|s28 364,207 479,248','wall 1,1 2,1 3,1;ruin 4,1 10,3;pillar 11,3 13,5 13,9;torch 12,5 12,9;fence 6,8 7,8;broken 4,3;red 14,5'],
 bellhollow:['Market and watch','33472e 586638 805836','r38 0,445 170,460 320,478 594,490 820,475 1120,467|s59 189,492 323,482 396,464|t28 170,472 152,567 170,760|t32 469,485 446,357 558,311 652,327 698,475 725,757|t24 340,437 363,340 465,353|s26 398,474 480,564 634,605 709,569|g48 834,589 977,574|g37 680,339 829,342','fence 24,18 25,18 27,18 28,18 29,18 30,18;hay 30,17 29,17;barrel 26,17 25,17;crate 27,17;table 17,17 18,17 19,17;crop 17,16 18,16;green 19,16;torch 20,17;pillar 31,12 31,16;gold 32,12 32,16;timber 4,17 5,17;bucket 12,16;roses 7,14 9,13 14,17 21,18'],
 sanctuary_farm:['Irrigated terraces','46532c 727239 885b38','r27 176,0 163,127 174,194 224,392 323,436 328,480|r27 0,181 207,188 371,180 640,184|t19 402,181 437,238 428,365 352,430|w20 518,323 556,376 561,480|w33 551,325 501,325|s17 153,372 176,206','fence 0,6 1,6 2,6 3,6 7,6 8,6 10,6 11,6 12,6;hay 1,3 2,3 1,4;bucket 13,9 12,12;crop 14,3 15,3 16,3 17,3;timber 10,12 11,12;crate 3,4 4,4;green 5,3;lily 16,10'],
 outer_woods:['Rangers ford','243a28 39502b 705037','r31 85,0 82,108 181,171 228,234 241,480|r26 0,189 157,170 332,221 480,202|w17 315,4 303,104 345,199 321,296 361,386 340,494|b32 287,204 388,217|t20 220,335 103,359 63,281 137,185|t15 288,215 248,112 315,53','timber 8,5 11,5 8,8 11,8;torch 9,5 10,8;fence 1,8 1,9 1,10 2,11;crate 2,9;bucket 3,10;gold 6,11;ruin 12,3;rock 8,12;vine 12,4'],
 crooked_path:['Ridge and quarry','2d3822 514f27 765332','r31 0,285 206,274 336,185 492,125 667,158 835,229 990,316 1143,348 1280,320|r30 482,0 455,113|t21 232,0 281,113 337,185|r24 0,503 135,424 226,267|t19 480,135 431,315 507,430 672,401 774,238|t17 894,239 1004,155 1107,223 1160,333|w23 849,549 998,456 1088,466 1280,428','ruin 12,8 16,12 23,10 29,6;timber 6,6 7,6 8,6;barrel 7,5;broken 27,15 28,14;rock 27,4 28,4 29,4 31,4 32,5 33,5;ore 30,5 29,5;wall 17,9 18,9 19,9 20,9;crack 21,9;steps 20,10;red 16,9;torch 24,6 36,9'],
 deep_forest:['Bastion of the oath','162b24 33442a 51372b','r28 485,640 482,428 545,305 737,323 936,333 1105,342 1256,267 1437,235|t21 117,410 325,446 493,427|r22 565,311 651,179 641,0|t18 763,323 828,160 1060,132 1136,347|t20 487,453 706,533 967,431 1062,336|s38 999,337 1230,304 1409,214|s45 1259,315 1521,304 1625,204','wall 38,2 39,2 40,2 41,2 43,2 44,2 46,2 47,2 48,2;ruin 42,2 45,2 49,2;pillar 36,7 36,12 39,5 39,11;red 37,7 37,12 40,3 48,3;torch 38,6 38,11;cross 25,4 26,5 27,4 29,5;broken 28,5;grave 25,5 29,4;timber 19,14 20,14;gold 21,14;rock 18,3 22,3'],
 silent_mire:['Sunken embankment','17332d 2a4834 564630','w40 40,490 214,398 303,438 410,502 693,509 815,394 1022,534|w33 390,0 321,133 425,233 353,345 400,482|w32 736,23 832,123 887,246 1085,355|r28 0,217 183,212 332,193 500,156 697,155 893,189 1120,180|b23 184,210 351,185 484,147|b29 773,172 902,193|b20 0,332 138,304 190,209|t22 882,189 884,337 1026,404 1077,343|b18 331,194 324,319 433,383 562,423 668,367','ruin 7,4 11,4 25,3 30,9 32,13;timber 9,4 9,7 11,8 12,9 12,12 15,14 21,12;vine 12,5;rock 7,12 21,17 25,14;lily 4,13 12,15 23,13 27,6 29,8;torch 6,5 14,3 26,4 33,4;broken 31,8 33,9;grave 29,14 31,15'],
 broken_bell_shrine:['Fractured nave','252936 353b40 504743','s33 0,280 146,266 304,293 500,280 820,285|s39 475,89 475,515|t19 177,250 202,126 463,86 725,122 814,214|t19 166,309 216,467 507,517 777,468 832,330','wall 8,2 9,2 10,2 12,2 13,2 16,2 17,2 20,2 21,2;crack 11,2 19,2;ruin 5,5 9,3 19,3 21,14 6,13;pillar 6,5 6,11 12,3 16,3 12,14 16,14;gold 7,5 7,11 17,3;torch 8,5 8,11 19,14;grave 24,4 25,5 25,13 26,13;cross 25,4 24,13'],
 sub_bell_workshop:['Bronze foundry','272427 493e36 805439','s22 240,0 240,365|b25 60,261 410,261','wall 0,1 1,1 2,1 3,1 4,1 5,1 6,1 8,1 9,1 10,1 11,1 12,1 13,1 14,1;brace 0,0 8,0;beam 1,0 2,0 3,0 4,0 5,0 9,0 10,0 11,0 12,0 13,0;braceR 6,0 14,0;pillar 1,2 5,2 9,2 13,2 1,8 13,8;fire 2,2 3,2;coal 4,2;anvil 3,4 4,5;table 2,5 2,6;hammer 3,5;axe 3,6;books 10,2;shelf 11,2 12,2;crate 11,3;bucket 4,3;mat 5,6 6,6;gold 6,1 8,1;wood 0,5 14,5;urn 11,8;timber 10,10 11,10;torch 1,5 13,5'],
 sub_root_cellar:['Underground cistern','1b2425 34362b 604930','r21 317,0 323,89 235,123 182,198 234,251 304,297 320,400|t25 316,107 406,150 489,227 413,284 296,294|w36 456,226 500,255 526,307|w16 513,288 522,349 595,402|t16 209,146 125,154 87,220','brace 6,2 11,2 4,8 13,9;beam 7,2 8,2 12,2 5,8 6,8 14,9;braceR 13,2 7,8 15,9;vine 6,3 11,3 3,2 16,3;vineB 8,3 12,3 17,3;torch 5,4 13,4 11,9;stal 2,4 4,2 16,2 16,9 17,10;ore 16,7 17,8;ruin 9,3 6,7;rock 14,8 13,8 6,6;bucket 12,7;crate 1,9 2,9;shard 3,6 4,7'],
 ancient_rune_puzzle:['Fractured archive','1a302c 384c42 67624e','s31 0,104 192,119 373,169|s28 190,23 192,260|w16 31,178 86,220 160,251 238,257 308,219 372,200','wall 3,1 4,1 7,1 8,1;ruin 2,2 9,2 2,5 10,5;broken 4,6 8,6;torch 3,2 8,2;crack 6,1;rock 9,6;flute 1,3 10,3;shard 3,5 8,5'],
 sub_whispering_clearing:['Pilgrim hollow','1a2828 364638 67533a','t22 236,0 209,77 178,165 216,257 242,358|t20 179,157 240,146 370,167|t15 56,283 109,214 180,168|s22 256,231 291,260 353,287','ruin 2,3 3,7 9,3;crack 4,2 5,2 7,2;flute 6,2 2,5;torch 8,7 10,8;shard 4,8 5,9 7,3;vineB 3,3 7,8;broken 9,6'],
 forgotten_sanctum:['Terraces of the vigil','1c3936 31543c 786348','s22 1206,1184 1364,1187 1578,1078|t19 1890,2077 2080,2190 2313,2108 2368,1943 2156,1885|s22 1290,706 1481,564 1846,564 1995,701 1835,850 1460,850 1290,706','ruin 28,36 32,32 37,37 39,35;pillar 29,35 31,35 33,35 35,35 48,41 58,41 48,46 58,46 44,31 58,31;gold 30,35 34,35 45,31 57,31;torch 47,43 59,43 46,32 56,32;shard 66,60 70,63 71,67 68,68;green 63,62 70,60;cross 40,18 42,15 61,15 63,18;broken 39,20 65,23;ruin 37,22 66,21;gold 48,14 55,14'],
 abyssal_chasm:['Basalt causeway','151620 403946 695954','v113 40,64 416,220 699,224 936,403 1311,441|s39 623,640 601,494 500,352 603,242 737,139 893,112|b31 502,358 654,199|t23 605,468 846,481 902,566','ruin 13,12 17,14 19,5 22,7 24,2;torch 16,13 18,13 19,6 23,5;rock 10,13 22,15 23,15 26,5;shard 18,4 21,2 24,7'],
 drowned_mire_depths:['Reed islands','163033 375146 58432b','w130 46,371 312,224 693,393 1093,213|b26 492,0 496,167 415,244 388,429 565,529 803,492|b22 412,262 608,303 786,204 970,168','ruin 9,7 10,9 24,6 25,8 26,6;timber 11,9 11,12 13,14 18,10 20,8;rock 21,4 22,4 20,5;lily 4,10 7,8 14,10 15,11 21,11 24,14 26,13 29,10;vineB 12,13 20,8'],
 whispering_grove_sanctum:['Orchard of echoes','192e28 446239 786043','t25 472,448 462,288 306,220 372,112 524,98 660,204 564,318 464,290|w39 261,0 233,132 121,277 53,435|s27 316,222 494,188 650,201','pillar 11,4 15,3 19,4 10,8 19,8;green 12,4 17,4;roses 13,7 14,8 16,7 17,7 7,9;ruin 9,6 20,7;vine 10,7 18,5'],
 sunken_crypt_ruins:['Flooded cloister','242434 454756 645347','w50 103,477 370,416 519,492 811,345 1160,408|s39 579,640 583,126 254,121 246,342 821,342 830,133 569,133|b28 581,384 583,543','wall 10,6 11,6 12,6 13,6 19,6 20,6 21,6 22,6;pillar 9,7 14,7 20,7 23,7;grave 10,8 11,8 12,8 13,8 20,8 21,8 22,8;cross 15,8 19,8;ruin 6,10 28,10;torch 17,5 19,5'],
 veil_origin_cavern:['Crystal fault','201c32 463957 756276','v70 195,424 397,352 600,495 817,350 1170,338|t25 326,0 309,185 447,276 637,264 766,133 923,198|s23 438,283 526,387 693,431 822,529|w40 39,70 159,128 121,284','stal 5,8 7,8 19,4 20,4 22,5 29,4 28,9;ore 14,7 17,6 21,7 26,15 27,15;shard 16,7 18,8 24,16 26,14;torch 10,2 10,4;rock 12,10 17,11 23,8']
};
const clamp=t=>Math.max(0,Math.min(t,1)),rgb=str=>str.match(/../g).map(c=>parseInt(c,16)),mix=(a,b,t)=>a.map((n,j)=>n+(b[j]-n)*t);
const noise=(x,y)=>{let q=Math.imul(x|0,374761393)+Math.imul(y|0,668265263);q=Math.imul(q^(q>>>13),1274126177);return ((q^(q>>>16))>>>0)/4294967296};
const layouts=[];
for(const zone of zones){
 const id=zone.id, [name,palette,paths,decor]=regions[id], draft=zone.status==='pending_construction',magic=id===san.id;
 const dir=draft?tiled+'drafts/':magic?'public/assets/maps/forgotten-sanctum/':'public/assets/maps/world-reforge/';
 const f=dir+id+'.tmj',m=json(f),w=m.width,h=m.height,W=w*32,H=h*32;
 if(m.tilesets.some(t=>t.name==='Evolution masonry'))throw Error('Keep authored V2 edits');
 const reg=magic?san:maps.find(r=>r.id===id),zoneBounds=zone.bounds;
 const C=palette.split(' ').map(rgb),water=rgb(magic?'126c77':id==='silent_mire'?'133933':'204953');
 const lanes=paths.split('|').map(p=>{const [type,...coords]=p.split(' ');return {kind:type[0],radius:+type.slice(1),points:coords.map(z=>z.split(',').map(Number))}});
 const pixels=new PNG({width:W,height:H}),work=id==='sub_bell_workshop',cellar=id==='sub_root_cellar',rune=id==='ancient_rune_puzzle',shrine=id==='broken_bell_shrine',farm=id==='sanctuary_farm',deep=id==='deep_forest';
 const floor=(x,y,a,b,c,base)=>{const u=(x+(Math.floor(y/18)%2)*16)%32,v=y%18;
 const edge=u<2||v<2;return mix(base,edge?[11,15,18]:[145,146,127],edge?.65:(v<=3?.28:.09)+noise((x-u)/32,(y-v)/18)*.12)};
 const laneField=new Uint8Array(W*H),edgeField=new Float32Array(W*H);
 for(const [n,l] of lanes.entries()){
 for(let i=1;i<l.points.length;i++){
 const [x1,y1]=l.points[i-1],[x2,y2]=l.points[i],dx=x2-x1,dy=y2-y1;
 const p=l.radius+15;
 for(let y=Math.max(0,(Math.min(y1,y2)-p)&~1);y<Math.min(H,Math.max(y1,y2)+p);y+=2)for(let x=Math.max(0,(Math.min(x1,x2)-p)&~1);x<Math.min(W,Math.max(x1,x2)+p);x+=2){
 const t=clamp(((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy)),dist=Math.hypot(x-x1-dx*t,y-y1-dy*t),wiggle=(l.kind==='b'?0:Math.sin(x/16+y/25)*3+Math.cos(y/13-x/37)*3+(noise(x>>2,y>>2)-.5)*7);
 let edge=l.radius-dist+wiggle,index=y*W+x;
 if(edge<-6)continue;
 if(laneField[index]!==n+1||edgeField[index]<edge){laneField[index]=n+1;edgeField[index]=edge}
 }}
 }
 for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
 const a=noise(x>>1,y>>1),b=noise(x>>3,y>>3),c=noise(x>>4,y>>4);
 const hill=Math.sin(x/44+Math.cos(y/37))+Math.cos(y/39+x/164)+.55*Math.sin(x/22+y/14);
 const tone=clamp(.42+hill*.14+(b-.5)*.15+(c-.5)*.18+(.5-a)*.06);
 let col=mix(C[0],C[1],Math.round(tone*8)/8),light=(a-.5)*8+(b-.5)*4;
 const idx=y*W+x,l=lanes[laneField[idx]-1],edge=edgeField[idx];
 const border=Math.min(x,y,W-x,H-y);
 if(magic){light+=4*Math.cos(x/71+y/70);if(x>990&&x<2295&&y>300&&y<1000)col=mix(col,[61,65,51],.38)}
 if(cellar||id==='veil_origin_cavern'||id==='abyssal_chasm'){
  const dist=Math.min(x,W-x,y*1.5,(H-y)*1.45)+hill*10+8*b;
  if(dist<63){col=floor(x,y,a,b,c,[43,43,42]);light+=dist<15?-31:dist<34?-17:(y%18<6?9:-4)}
 }
 if(work){col=floor(x,y,a,b,c,[64,62,57]);
 if((x<145||x>333)&&y>86&&y<333)col=mix(col,[94,61,34],y%14<2?.18:.8);
 if(border<28||y<50)col=floor(x,y,a,b,c,[31,30,31]);
 const heat=clamp(1-Math.hypot(x-98,y-80)/126);col=mix(col,[222,94,25],heat*heat*.6)}
 if(l){
 const k=l.kind;let v=C[2];
 if(k==='w'||k==='v'){
 v=k==='v'?rgb('0b0d19'):water;
 if(edge<8)v=mix(v,C[1],.44);
 if(edge>=8&&edge<12)light+=20;
 if(edge>12)light+=k==='v'?-7:((noise(x>>4,y>>1)>.946?17:-1)+4*Math.sin(x/20+y/5));
 }else if(k==='s')v=floor(x,y,a,b,c,[63,64,59]);
 else if(k==='b'){const u=(id==='outer_woods'?x:y)%12;v=u<2?[37,28,24]:u<4?[135,98,64]:[95,70,48];if(edge<4)v=[57,43,33]}
 else if(k==='g')v=[62,76,37];
 else {v=mix(C[2],C[0],k==='r'?.15:.36);light+=edge<4?-13:edge<9?-7:0;if(a>.988)light+=26}
 col=mix(col,v,clamp((edge+6)/10));
 }else if(a>.985)light+=11;
 if(farm&&y>=236&&y<404&&((x>38&&x<135)||(x>231&&x<410))){
 col=y%24<7?[50,35,24]:[82,52,32];if(x%22<5&&y%24>13&&y%24<20)col=[111,137,62]
 }
 const fort=deep&&x>1250&&x<1690&&y>86&&y<400, nave=shrine&&x>203&&x<772&&y>85&&y<516;
 if(fort||nave||rune&&Math.abs(x-196)+Math.abs(y-133)<165){
 const base=fort?[60,53,45]:nave?[69,69,78]:[44,69,65];
 col=floor(x,y,a,b,c,base);
 if(nave&&Math.abs(y-282)<46)col=mix(col,[100,47,46],Math.abs(y-282)>41?.83:.46);
 if(nave&&Math.abs(x-476)<38||fort&&Math.abs(x-1472)<31)light+=7;
 if(rune&&Math.abs(x-196)+Math.abs(y-133)>145)light+=14;
 if(fort&&Math.min(x-1250,1690-x,y-86,400-y)<9)light+=17;
 }
 if(id==='silent_mire'&&Math.abs(x-923)+Math.abs(y-318)*1.4<148){
 col=mix(col,[66,78,57],.55);if(y%24<2&&x%64<50)light-=5}
 if(id==='bellhollow'&&Math.abs(x-316)+Math.abs(y-486)<134)col=floor(x,y,a,b,c,[80,74,60]);
 if(id==='sub_whispering_clearing'&&Math.abs(Math.hypot(x-184,y-173)-107)<4&&a>.17)col=[72,103,87];
 if(!l&&border<48&&!magic)light-=clamp((48-border)/50)*12;
 const p=col.map(n=>Math.max(0,Math.min(255,Math.round(n+light))));
 const j=idx*4;
 for(const offset of [j,j+4,j+W*4,j+W*4+4]){pixels.data[offset]=p[0];pixels.data[offset+1]=p[1];pixels.data[offset+2]=p[2];pixels.data[offset+3]=255}
 }
 const graphic=id+'-landscape.png';
 fs.writeFileSync(dir+graphic,PNG.sync.write(pixels));
 const baseTile={name:name+' terrain',image:graphic,imagewidth:W,imageheight:H,columns:w,tilecount:w*h,tilewidth:32,tileheight:32,margin:0,spacing:0};
 const gid=Math.max(...m.tilesets.map(t=>t.firstgid+t.tilecount));
 const architecture=path.relative(dir,out+'architecture.png').replaceAll('\\','/');
 const kitGid=gid+w*h;
 const ground=m.layers[0];ground.data=Array.from({length:w*h},(_,n)=>gid+n);
 // The live groups still own all script hooks, save anchors and colliders.
 m.layers=m.layers.filter(l=>l===ground||l.type!=='tilelayer'||magic);
 m.tilesets=m.tilesets.filter(t=>!t.image||magic);
 m.tilesets.push({...baseTile,firstgid:gid},{name:'Evolution masonry',firstgid:kitGid,image:architecture,imagewidth:atlas.width,imageheight:atlas.height,columns:10,tilecount:atlas.width*atlas.height/1024,tilewidth:32,tileheight:32,margin:0,spacing:0});
 const layer=(name,opacity=1)=>({id:m.nextlayerid++,name,type:'tilelayer',visible:true,x:0,y:0,opacity,width:w,height:h,data:Array(w*h).fill(0)});
 const arch=layer('Architecture and workstations');
 const lay=(n,x,y)=>{if(!kit[n]||x<0||y<0||x>=w||y>=h)throw Error([id,n,x,y]);arch.data[y*w+x]=kitGid+keys.indexOf(n)};
 if(work||cellar)for(let j=1;j<h-1;j++){lay(work?'wall':'boulder',0,j);lay(work?'wallB':'boulder',w-1,j)}
 for(const cmd of decor.split(';')){let [n,...pts]=cmd.split(' ');for(let p of pts)lay(n,...p.split(',').map(Number))}
 if(magic){
 const stone=m.layers.find(l=>l.name==='Stonework');
 stone.data.forEach((g,k)=>{
 const x=k%w,y=Math.floor(k/w);if(x<31||x>72||y<9||y>31)return;
 if(g&&((x<37||x>65)&&y>17&&y<25||(x<41||x>61)&&y>26))stone.data[k]=0;
 if(y>=15&&y<=25&&x>=40&&x<=62&&(x===40||x===62||y===15||y===25))stone.data[k]=50;
 });
 }
 m.layers.splice(m.layers.findIndex(l=>l.type==='objectgroup'),0,arch);
 if(reg)reg.images=[...new Set(m.tilesets.flatMap(t=>t.image?[t.image]:t.tiles.map(o=>o.image)))];
 const ref=(name,objects)=>m.layers.push({type:'objectgroup',id:m.nextlayerid++,name,objects:objects.map(o=>({id:m.nextobjectid++,rotation:0,visible:true,...o})),visible:false,opacity:1,x:0,y:0,draworder:'topdown'});
 ref('Navigation · design paths',lanes.filter(l=>!['w','v'].includes(l.kind)).map(l=>({name:'width '+2*l.radius,x:0,y:0,polyline:l.points.map(([x,y])=>({x,y}))})));
 ref('Spawn · registry',[{name:zone.id,x:zone.defaultSpawn.x-zoneBounds.x,y:zone.defaultSpawn.y-zoneBounds.y,point:true}]);
 if(!m.layers.some(l=>l.name.startsWith('Zone Triggers')))ref('Zone Triggers (Reference)',zone.transitions.map(t=>({...t.triggerRect,x:t.triggerRect.x-zoneBounds.x,y:t.triggerRect.y-zoneBounds.y,name:t.id})));
 layouts.push({id,name,mode:draft?'DRAFT':'ACTIVE',bounds:zoneBounds,paths:lanes,source:f,portals:zone.transitions.map(t=>({id:t.id,to:t.toZone,rect:t.triggerRect}))});
 save(f,m);console.log(id,W,H);
}
save(active,maps);save(forgot,san);save(tiled+'world-layout.json',layouts);
const world=tiled+'HOLLOW_WOODS.world',obj=json(world);if(!obj.maps.some(m=>m.fileName.includes('forgotten_sanctum')))obj.maps.push({fileName:'../../../public/assets/maps/forgotten-sanctum/forgotten_sanctum.tmj',...san.bounds});save(world,obj);
