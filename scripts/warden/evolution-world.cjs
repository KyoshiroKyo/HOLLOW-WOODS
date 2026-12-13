const fs=require('fs'),path=require('path'),{PNG}=require('pngjs'),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex');
const read=f=>JSON.parse(fs.readFileSync(f)),save=(f,t)=>fs.writeFileSync(f,JSON.stringify(t,null,2)+'\n');
const registry='src/data/tiledWorldMaps.json',sanctum='src/data/forgottenSanctum.json',maps=read(registry),s=read(sanctum);
const env='public/assets/environment/',dir=env+'vigil/',src='reference/tiled/world-reforge/SpiderDave/',original=fs.readFileSync(src+'plants_2.png');
if(hash(original)!=='8f9249e20ea61e7ba386989a2e7f933e783a3aaa6e4cc5b41a759f9aeab10043')throw Error('sheet');
fs.mkdirSync(dir,{recursive:true});
const sheet=PNG.sync.read(original);
const meta={title:'Flowers',author:'SpiderDave',source:'https://lpc.opengameart.org/content/flowers',file:'https://lpc.opengameart.org/sites/default/files/plants_2.png',license:'CC0',attribution:'No attribution required',downloaded:'2026-12-13',sha256:hash(original),changes:'Color key #222034, 12x24 sprites packed into six layered border arrangements. Original retained in reference/tiled.',derived:{}};
const beds={iris:[8,38,39,40,41,53,54],rose:[7,32,33,34,35,36,37,62],rush:[0,1,2,4,6,10,16],fern:[1,12,15,16,18,20,22,23],bell:[0,43,45,46,47,48,49],cap:[0,64,65,66,67,70,74,76,77]};
for(let [n,ids] of Object.entries(beds)){
 const bed=new PNG({width:52,height:32});let i=0;
 for(let [x,y] of [[6,1],[21,0],[35,2],[13,4],[29,5],[0,7],[40,8],[18,8],[26,8]]){
 const tile=ids[i++%ids.length];for(let v=0;v<24;v++)for(let u=0;u<12;u++){let j=4*(v*sheet.width+12*tile+u);if(sheet.data[j+3] && sheet.data.readUInt32BE(j)!==0x222034ff)sheet.data.copy(bed.data,4*((y+v)*52+x+u),j,j+4)}
 }let b=PNG.sync.write(bed);meta.derived[n]=hash(b);fs.writeFileSync(dir+n+'.png',b)
}
save(dir+'CREDITS.json',meta);
const props={oak:'trees/tree_mossy_oak_grand',pine:'trees/tree_mist_pine',ash:'trees/tree_weeping_willow',dead:'trees/tree_withered_gnarled',lamp:'props/prop_lantern_post',pot:'props/prop_cauldron_tripod',log:'v14/props/prop_fallen_log_mossy_v14',roots:'v14/props/prop_tangled_roots_v14',slab:'v14/props/prop_ancient_monolith_v14',stone:'v14/props/rock_large_mossy_v14',barrel:'v14/village/prop_barrel_aged_v14',box:'v14/village/prop_crate_weathered_v14',wood:'v14/village/prop_chopped_wood_v14',leaves:'foliage/decal_autumn_leaves',glow:'foliage/decal_glowing_mushrooms',mud:'foliage/decal_swamp_puddle',grit:'foliage/decal_pebbles_stones',reed:'v14/foliage/prop_swamp_cattails_v14'};
const scenes={
 fog_crossing:['Moss trail','fern 58 124;pine 85 116 1;cap 107 127;leaves 156 245;log 212 303;cap 188 298;fern 238 267;iris 326 120;oak 366 114;fern 389 119;grit 440 241','trail 60 198 143 177 231 194 359 209 479 193'],
 bellhollow:['Well garden','rose 121 577;bell 212 572;barrel 306 573;rose 427 575;lamp 510 566;bell 639 505;bell 703 511;rose 655 406;ash 935 371;rose 929 375;oak 1007 363;fern 1023 387;box 806 637;wood 833 641;iris 917 657;leaves 824 536','gravel 342 491 395 570 509 613 651 617 810 607;trail 777 462 854 390 964 372'],
 sanctuary_farm:['Orchard and pond','box 53 218;barrel 88 221;rose 324 222;bell 410 231;rush 470 351;reed 481 347;iris 527 385;reed 551 332;ash 577 305;fern 581 310;oak 433 135;rose 454 132;rose 553 119;oak 541 105;wood 367 441','trail 171 180 310 189 442 222 466 272 445 363 333 411'],
 outer_woods:['Ford','pine 159 117;cap 194 133;oak 388 120;fern 402 136;reed 348 236;iris 366 263;rush 342 338;reed 315 412;iris 379 418;ash 404 404;log 79 378;cap 98 379;leaves 261 417','trail 233 336 296 371 373 363 437 300'],
 crooked_path:['Fallen caravan','pine 117 192;fern 130 196;cap 231 227;leaves 252 323;oak 252 155;log 279 169;box 250 173;box 310 176;grit 390 183;wood 478 467;dead 490 458;leaves 545 479;oak 754 430;fern 769 444;dead 994 234;log 1032 250;glow 1053 251;mud 1167 438;rush 1204 453;reed 1238 432','trail 85 269 132 204 265 166 330 189 381 233;trail 415 249 427 342 496 427 644 455 748 393 765 303;bog 927 255 1024 225 1103 293 1146 379'],
 deep_forest:['Oath avenue','oak 417 569;cap 458 564;pine 564 611;leaves 629 557;log 755 483;roots 816 493;fern 791 475;ash 882 160;cap 901 168;pine 687 118;fern 718 119;lamp 1154 272;lamp 1154 426;grit 1204 376;rose 1236 405;leaves 1284 259;leaves 1544 343;grit 1653 206;rose 1628 381;pine 1199 105;oak 1100 128;fern 1107 132','trail 559 341 584 440 682 496 840 505 916 405;gravel 951 355 1101 344 1218 312 1281 237;trail 569 306 642 185 736 127 885 137'],
 silent_mire:['Drowned shore','ash 107 477;rush 106 489;reed 175 404;mud 211 425;dead 284 482;roots 251 494;glow 288 455;reed 328 371;rush 378 410;mud 436 489;reed 541 457;dead 628 518;rush 652 523;glow 589 504;mud 812 412;reed 829 391;iris 903 468;dead 993 524;reed 998 520;grit 1076 511;reed 855 160;ash 940 126;iris 963 141','bog 70 442 182 411 289 482 391 405 550 478 675 522;bog 754 425 845 375 991 521;trail 339 249 338 342 444 412 552 401 741 339 855 256'],
 ancient_rune_puzzle:['Submerged dial','rush 57 209;reed 41 183;glow 110 255;roots 317 214;iris 340 157;grit 163 191;grit 264 98','bog 41 148 78 218 159 250 282 232 341 164'],
 broken_bell_shrine:['Processional stones','dead 108 190;roots 120 196;iris 167 210;dead 160 485;lamp 202 394;lamp 202 235;grit 327 158;grit 573 455;leaves 690 237;slab 807 159;slab 852 205;slab 826 457;slab 777 484;iris 818 474;iris 848 214;ash 899 115;stone 842 405','gravel 104 315 161 204 241 132 426 71 631 86 780 165 845 291 776 432 594 525 348 504 178 414 104 315'],
 sub_whispering_clearing:['Echo ring','roots 62 115;glow 85 122;iris 137 80;iris 213 68;fern 311 90;glow 317 221;iris 331 278;glow 94 277;cap 132 318','gravel 80 127 149 91 251 106 305 176 280 265 183 280 99 230 80 127'],
 sub_bell_workshop:['Foundry','wood 63 112;box 114 102;barrel 85 109;lamp 147 98;lamp 335 98;box 400 96;box 377 86;grit 145 215;grit 301 267;barrel 56 307;wood 94 309;box 63 335;pot 382 310;wood 416 332','planks 50 79 114 81 148 136;planks 411 71 392 226 403 331;planks 47 324 135 321 221 351 318 338 413 308'],
 sub_root_cellar:['Spring vault','roots 65 132;roots 133 79;cap 110 142;glow 82 213;barrel 97 305;box 122 313;lamp 221 95;lamp 380 95;roots 503 102;roots 560 134;glow 489 217;reed 506 269;iris 471 295;pot 196 304;box 573 309;wood 540 313','gravel 312 12 294 91 231 132 130 152 100 230 192 274 313 261 319 386;bog 437 210 476 243 472 288;trail 317 140 419 122 530 166 494 217 403 258 313 261'],
 forgotten_sanctum:['Vigil gardens','lamp 1552 2265;lamp 1756 2265;iris 1530 2276;iris 1779 2276;lamp 1601 1501;lamp 1816 1501;iris 1562 1511;iris 1842 1508;lamp 1601 1354;lamp 1816 1354;rose 1040 1215;rose 939 1151;iris 1147 1098;lamp 1379 963;lamp 1893 963;iris 1356 978;iris 1914 978;grit 1254 708;grit 1963 664;leaves 1841 824;leaves 1315 583;grit 1678 511;iris 2120 2051;iris 2201 2000;iris 2141 1939;rose 2308 1930;rose 2276 2118;bell 2202 2169;iris 2035 2127;iris 1982 2011;rush 1162 2087;reed 1152 2059;iris 1087 2147;reed 1027 2151;iris 965 2158;reed 943 1986;iris 971 1932;reed 1090 1934;iris 1138 1961;iris 2311 1017;rush 2382 935;iris 2381 876;reed 2447 846;iris 2328 1118','']
};
const tiles={trail:'tiles/tile_dirt_trail',bog:'v14/tiles/tile_swamp_mud_v14_b',planks:'v14/tiles/tile_wood_plank_weathered_v14',gravel:'v14/tiles/tile_cobble_road_v14'};
for(const m of [...maps,s]){
 const base='public/'+(m.mapDirectory||'assets/maps/world-reforge')+'/',file=base+m.id+'.tmj',t=read(file),[theme,set,lines]=scenes[m.id];
 const generated=t.tilesets.some(x=>x.name==='Vigil flora');
 let gid=Math.max(...t.tilesets.map(x=>x.firstgid+x.tilecount)),oid=t.nextobjectid,lid=t.nextlayerid;
 const add=image=>{if(!m.images.includes(image))m.images.push(image)};
 if(lines){
 const width=t.width*32,height=t.height*32,field=new PNG({width,height}),data=Array(t.width*t.height).fill(0);
 for(const line of lines.split(';')){
 const [style,...args]=line.split(' '),pts=args.map(Number),tex=PNG.sync.read(fs.readFileSync(env+tiles[style]+'.png')),r={trail:22,gravel:27,bog:52,planks:68}[style];
 for(let i=0;i<pts.length-2;i+=2){
 const [u,v,b,c]=pts.slice(i,i+4),dx=b-u,dy=c-v;
 for(let y=Math.max(0,Math.min(v,c)-r-12);y<Math.min(height,Math.max(v,c)+r+12);y++)for(let x=Math.max(0,Math.min(u,b)-r-12);x<Math.min(width,Math.max(u,b)+r+12);x++){
 const w=Math.min(1,Math.max(0,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy))),X=x>>2,Y=y>>2;
 const edge=Math.hypot(x-u-w*dx,y-v-w*dy)+4*Math.sin(.22*X+.32*Y)+3*Math.cos(Y*.54-X*.18)+((X*17+Y*31+X*Y)%7)-3;
 if(edge>=r)continue;
 let j=(y*width+x)*4,k=((y%tex.height)*tex.width+x%tex.width)*4,alpha=Math.round(tex.data[k+3]*(style==='planks'?.86:style==='trail'?.34:.44)*Math.min(1,(r-edge)/(r*.61)));
 if(alpha<=field.data[j+3])continue;
 tex.data.copy(field.data,j,k,k+3);field.data[j+3]=alpha;
 const ix=(y>>5)*t.width+(x>>5);data[ix]=gid+ix;
 }
 }}
 const image=m.id+'-verges.png';fs.writeFileSync(base+image,PNG.sync.write(field));add(image);
 t.tilesets.push({firstgid:gid,name:theme,image,imagewidth:width,imageheight:height,columns:t.width,tilecount:data.length,tilewidth:32,tileheight:32,margin:0,spacing:0});gid+=data.length;
 t.layers.splice(1,0,{name:theme,id:lid++,type:'tilelayer',data,width:t.width,height:t.height,x:0,y:0,visible:true,opacity:1});
 }
 if(generated)continue;
 const ts={firstgid:gid,name:'Vigil flora',columns:0,margin:0,spacing:0,tilewidth:1,tileheight:1,tiles:[],tilecount:0};t.tilesets.push(ts);
 for(const record of set.split(';')){
 let [n,X,Y,scale]=record.split(' '),x=+X,y=+Y;
 const asset=props[n]||'vigil/'+n,raw=fs.readFileSync(env+asset+'.png'),image='../../environment/'+asset+'.png';add(image);
 let tile=ts.tiles.find(k=>k.image===image);
 if(!tile){tile={id:ts.tilecount++,image,imagewidth:raw.readUInt32BE(16),imageheight:raw.readUInt32BE(20)};ts.tiles.push(tile);ts.tilewidth=Math.max(ts.tilewidth,tile.imagewidth);ts.tileheight=Math.max(ts.tileheight,tile.imageheight)}
 const big=['ash','oak','pine','dead','slab','lamp','roots','log','pot'].includes(n),factor=+(scale|| (big?1.2:beds[n]?1.5:1.25)),width=Math.round(tile.imagewidth*factor),height=Math.round(tile.imageheight*factor);
 const name=big?'Scenery':'Ground Details';let l=t.layers.find(l=>l.name===name);
 if(!l){l={name,id:lid++,type:'objectgroup',draworder:'topdown',objects:[],opacity:1,x:0,y:0,visible:true};t.layers.push(l)}
 l.objects.push({id:oid++,name:theme+' '+n+' '+x+'-'+y,visible:true,rotation:0,x:x-width/2,y,width,height,gid:gid+tile.id});
 }
 t.nextobjectid=oid;t.nextlayerid=lid;save(file,t);console.log(m.id,oid,ts.tilecount);
}
save(registry,maps);save(sanctum,s);
const proj='reference/tiled/world-reforge/HOLLOW_WOODS.tiled-project',j=read(proj);if(j.folders.length===2)j.folders.push('../../../public/assets/maps/forgotten-sanctum');save(proj,j);
