// Generates the editable Tiled map and a small pixel-precise terrain atlas from project-owned sources.
const fs=require('node:fs'),path=require('node:path');
const root=process.argv[2]??'.';
const {PNG}=require(require.resolve('pngjs',{paths:[root]}));
const base=path.join(root,'public/assets'), dir=path.join(base,'maps/forgotten-sanctum');
const local=(x,y)=>({x,y});
const origin={x:6144,y:-2880},size=32,cols=104,rows=80,W=cols*size,H=rows*size;
const source={
  grasses:['a','b','c'].map(c=>'environment/v14/tiles/tile_forest_grass_v14_'+c+'.png'),
  cobble:'environment/v14/tiles/tile_cobble_road_v14.png',
  floor:'environment/v14/tiles/tile_stone_floor_v14.png',
  props:{
    oak:'environment/trees/tree_mossy_oak_grand.png', willow:'environment/trees/tree_weeping_willow.png',
    pine:'environment/trees/tree_mist_pine.png', dead:'environment/trees/tree_withered_gnarled.png',
    monolith:'environment/v14/props/prop_ancient_monolith_v14.png', mossRock:'environment/v14/props/rock_mossy_forest_02_v14.png',
    gate:'environment/v14/props/structure_abyssal_gate_v14.png', log:'environment/v14/props/prop_fallen_log_mossy_v14.png',
    mushrooms:'environment/foliage/decal_glowing_mushrooms.png', fern:'environment/v14/foliage/prop_fern_cluster_v14.png',
    grass:'environment/foliage/decal_wild_grass.png'
  }
};
fs.mkdirSync(dir,{recursive:true});
let seed=0x497a21;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2**32;
const read=rel=>PNG.sync.read(fs.readFileSync(path.join(base,rel)));
const put=(png,x,y,color)=>{for(let c=0;c<4;c++)png.data[(y*png.width+x)*4+c]=color[c]??255;};
const pick=(a)=>a[Math.floor(random()*a.length)];
const atlasCols=16,atlasTiles=64;
const atlas=new PNG({width:32*atlasCols,height:32*Math.ceil(atlasTiles/atlasCols)});
const shades=[[.88,.97,.98],[.84,.94,1.02],[.89,.97,1.02],[.74,.91,.91],[1,1.02,.93],[.96,1.03,.96],[.96,1.05,1.12],[.82,1.03,1.1],[1.01,1.08,1.09]];
const materials=[...source.grasses,source.grasses[2],source.grasses[0],source.cobble,source.floor,source.floor,source.floor];
materials.forEach((file,i)=>{
  const png=read(file);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const j=(Math.floor(y*png.height/32)*png.width+Math.floor(x*png.width/32))*4;
    const greenMoss=[[40,57,46],[38,55,46],[41,59,49],[34,49,44],[42,62,50]];
    const light=.23*png.data[j]+.57*png.data[j+1]+.20*png.data[j+2];
    const base=i<5?greenMoss[i].map((v,c)=>Math.round(v+(light-87)*(c===1?.55:.45))):
      shades[i].map((v,c)=>Math.min(255,Math.round(png.data[j+c]*v*(i===5?.85:1))));
    put(atlas,x+i*32,y,base);
  }
});
const colors=[[18,50,55],[20,56,61],[23,61,66],[31,68,67],[38,67,65],[56,74,64]];
for(let i=9;i<15;i++){
  const baseColor=colors[i-9];
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const wave=Math.floor(2*Math.sin(y/3)+1.1*Math.sin((x+y)/5)+random()*4);
    put(atlas,x+i*32,y,baseColor.map((v,c)=>v+wave*(c===0?.7:1)));
  }
  for(let l=0;l<(i<13?6:9);l++){
    const x=Math.floor(random()*27),y=Math.floor(random()*32),len=2+Math.floor(random()*5);
    for(let h=0;h<len&&x+h<32;h++)put(atlas,x+h+i*32,y,baseColor.map(v=>Math.round(v+(l%4?8:16))));
  }
}

const routes={
 main:[[1648,2496],[1620,2340],[1420,2130],[1420,2040],[1648,1920],[1810,1790],[1760,1640],[1696,1520],[1680,1352],[1584,1200],[1472,1090],[1536,940],[1648,850]],
 lake:[[1420,2090],[1210,2140],[1118,2060],[994,1930],[920,1870],[770,1900],[656,2032]],
 garden:[[1480,2000],[1760,2090],[1990,2024],[2150,1910],[2270,1860],[2150,1750],[1810,1740]],
 ruins:[[1650,1214],[1460,1290],[1220,1270],[1080,1190],[970,1110],[1020,950],[1250,918],[1472,1090]],
 reeds:[[1680,1336],[1930,1370],[2130,1320],[2272,1160],[2290,1008],[2390,912]],
 waterfall:[[1648,870],[1820,860],[2012,844],[2110,710],[2170,520],[2340,365]],
 river:[[-100,1630],[200,1720],[505,1670],[870,1520],[1140,1470],[1440,1510],[1695,1517],[1930,1524],[2150,1470],[2340,1320],[2470,1130],[2490,922],[2540,665],[2630,435],[2830,230],[3050,90]]
};
function dist(p,chain){
  let r=Infinity;
  for(let i=1;i<chain.length;i++){
    const a=chain[i-1],b=chain[i],dx=b[0]-a[0],dy=b[1]-a[1];
    const f=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));
    r=Math.min(r,Math.hypot(p[0]-a[0]-f*dx,p[1]-a[1]-f*dy));
  }
  return r;
}
const ellipse=(x,y,cx,cy,rx,ry)=>Math.hypot((x-cx)/rx,(y-cy)/ry);
const segments=Object.entries(routes).filter(([k])=>k!=='river').map(([,v])=>v);
const water=(x,y)=>Math.min(dist([x,y],routes.river)/(93+15*Math.sin(x/194)+9*Math.sin(y/133)),ellipse(x,y,520,1870,375,273));
const arena=(x,y)=>ellipse(x,y,1616,665,494,286);
const bridge=(x,y)=>x>1624&&x<1785&&y>1350&&y<1678;
const oldFloor=(x,y)=>x>914&&x<1120&&y>965&&y<1190;
const paths=(x,y)=>Math.min(...segments.map(v=>dist([x,y],v)));
const noise=(x,y)=>12*Math.sin(x/68)*Math.sin(y/122)+9*Math.cos(y/43+x/223);
const ground=[],pathsLayer=[],waterLayer=[],architecture=[],blocked=[],classes=[];
for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=i*32+16,y=j*32+16,d=dist([x,y],routes.main),route=paths(x,y)+noise(x,y),w=water(x,y),a=arena(x,y);
  const grove=ellipse(x,y,2120,1970,386,264);
  const boundary=x<78+noise(x,y)||x>W-88+noise(y,x)||y<75+noise(x,y)||y>H-55+noise(x,y);
  ground.push(a<1.1?5:grove<1.16?pick([2,3,5,5]):boundary?4:pick([1,1,1,2,2,3,3,4,5]));
  pathsLayer.push(route<(d<72?61:41)&&w>=1?6:route<67&&w>=1&&random()<.32?6:0);
  waterLayer.push(w<.70?pick([10,10,11]):w<.92?pick([11,11,12]):w<1.07?13:w<1.20?14:0);
  const crossing=bridge(x,y);
  const courtyard=a<1.06+noise(x,y)/400;
  const ruin=oldFloor(x,y)&&(!((i*7+j*13)%19===0));
  architecture.push((crossing&&y>1370&&y<1650)?(x<1644||x>1760?8:7):courtyard?(a>.91?9:pick([7,7,7,8])):ruin?pick([7,8,8,9]):0);
  blocked.push((w<.99&&!crossing)||(boundary&&!(x>1540&&x<1740&&y>H-110)));
  classes.push(w<1?'water':courtyard?'arena':grove<1?'garden':'forest');
}
// Neighbor-aware alpha edges keep the old winding tracks, pond and exposed
// stonework editable as cells while softening the visible tile boundaries.
function edgeVariants(layer,baseTile,offset,hasTile) {
  const original=[...layer];
  for(let mask=0;mask<16;mask++){
    const tile=offset+mask,tx=tile%atlasCols*32,ty=Math.floor(tile/atlasCols)*32;
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const dd=[y,31-x,31-y,x];
      const curve=dd.reduce((edge,dist,index)=>mask&(1<<index)?
        Math.min(edge,(dist-3+2*Math.sin((index%2?y:x)/4)+.8*Math.cos(x/3+y/4))/5):edge,1);
      const sx=(baseTile-1)*32+x,i=(y*atlas.width+sx)*4;
      put(atlas,tx+x,ty+y,[...atlas.data.subarray(i,i+3),Math.round(255*Math.max(0,curve))]);
    }
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const at=j*cols+i;
    if(original[at]!==baseTile)continue;
    const adjacent=[j>0&&hasTile(original[at-cols]),i<cols-1&&hasTile(original[at+1]),
      j<rows-1&&hasTile(original[at+cols]),i>0&&hasTile(original[at-1])];
    const mask=adjacent.reduce((sum,solid,index)=>sum+(solid?0:1<<index),0);
    if(mask)layer[at]=offset+mask+1;
  }
}
edgeVariants(pathsLayer,6,16,gid=>gid>0);
edgeVariants(waterLayer,14,32,gid=>gid>0);
edgeVariants(architecture,9,48,gid=>gid>0);
fs.writeFileSync(path.join(dir,'sanctum-terrain.png'),PNG.sync.write(atlas));
let next=1;
const groups={ collision:[], scenery:[], details:[], marks:[], fx:[] };
function rect(group,name,x,y,width,height,other={}){const o={id:next++,name,type:'',x,y,width,height,rotation:0,visible:true,...other};groups[group].push(o);return o;}
function marker(group,name,x,y,w=0,h=0){rect(group,name,x,y,w,h);}
for(let y=0;y<rows;y++){
  for(let x=0;x<cols;){
    if(!blocked[y*cols+x]){x++;continue;}
    const start=x;
    while(x<cols&&blocked[y*cols+x])x++;
    rect('collision',classes[y*cols+start]==='water'?'shore':'forest_edge',start*32,y*32,(x-start)*32,32);
  }
}
rect('collision','bridge_west_rail',1625,1415,13,196);
rect('collision','bridge_east_rail',1762,1415,13,196);
rect('collision','entry_far_edge',1518,2530,258,30);
const keys=Object.keys(source.props);
const prop=(key,x,y,w,h,solid=false,group='scenery')=>{
  rect(group,key,x-w/2,y,w,h,{gid:100+keys.indexOf(key)});
  if(solid)rect('collision',key,x-Math.min(20,w*.2),y-11,Math.min(40,w*.4),13);
};
for(const zone of [
  [630,610,520,430,120,['oak','pine','dead']], [378,1210,400,402,80,['pine','oak','dead']],
  [2500,1860,640,480,130,['oak','pine','willow']], [2600,505,620,410,106,['willow','pine','dead']],
  [780,2260,630,280,76,['willow','pine','oak']], [1185,1750,370,430,54,['oak','pine','willow']],
  [3000,2380,350,200,48,['pine','dead']], [1690,285,700,195,65,['oak','dead','pine']]
]){
  const [cx,cy,rx,ry,n,types]=zone;
  for(let i=0;i<n;i++){
    const x=Math.round(cx+(random()*2-1)*rx),y=Math.round(cy+(random()*2-1)*ry);
    if(x<50||x>W-50||y<50||y>H-45||paths(x,y)<86||water(x,y)<1.08||arena(x,y)<1.17||oldFloor(x,y))continue;
    const key=pick(types),w=key==='oak'?102+random()*38:key==='willow'?108+random()*30:65+random()*23;
    prop(key,x,y,Math.round(w),Math.round(w*(key==='pine'?1.22:1.02)),true);
  }
}
for(let i=0;i<305;i++){
  const x=Math.floor(90+random()*(W-180)),y=Math.floor(95+random()*(H-190));
  if(paths(x,y)<42||water(x,y)<1.12||arena(x,y)<.95||oldFloor(x,y))continue;
  const glow=ellipse(x,y,2120,1940,425,235)<1.2;
  prop(glow?pick(['mushrooms','mushrooms','fern']):pick(['grass','fern','mossRock','grass']),x,y,
    Math.floor(20+random()*22),Math.floor(13+random()*18),false,'details');
}
for(const [key,x,y,w,h,solid] of [
 ['gate',1648,2394,153,106,false],['monolith',1525,2390,35,62,true],['monolith',1775,2390,34,60,true],
 ['willow',756,1974,134,130,true],['mossRock',1035,1960,76,51,true],['mossRock',922,2122,67,46,true],
 ['oak',2156,2022,137,130,true],['mushrooms',2073,2090,43,33,false],
 ['mushrooms',2121,2111,40,31,false],['mushrooms',2212,2080,38,30,false],
 ['monolith',1016,1080,43,68,true],['monolith',950,1020,38,56,true],['monolith',1087,1040,47,68,true],
 ['log',962,1176,80,42,true],['mossRock',1107,1193,69,57,true],
 ['monolith',1634,1376,31,55,true],['monolith',1768,1352,31,55,true],
 ['mossRock',2370,428,101,79,true],['mossRock',2450,400,106,78,true],['mossRock',2493,452,122,80,true],
 ['mossRock',2550,481,103,77,true],['mossRock',2580,528,90,65,true],['mossRock',2575,600,112,71,true],
 ['gate',1648,972,138,86,false],['monolith',1545,961,34,62,true],['monolith',1766,958,34,62,true]
])prop(key,x,y,w,h,solid);
// Authored clusters follow shores, the formal entrance, and the old route.
for (const [key,x,y,w,h] of [
  ['fern',1005,2037,37,23],['fern',966,2048,30,19],['fern',930,2068,44,26],
  ['mossRock',961,2079,38,27],['mushrooms',1022,1999,29,22],
  ['mushrooms',2076,1979,37,26],['mushrooms',2126,1961,32,25],
  ['mushrooms',2162,1950,33,24],['mushrooms',2199,1937,31,25],
  ['fern',2154,1964,45,30],['mossRock',2101,2035,42,28],
  ['mossRock',957,1142,44,35],['fern',983,1137,29,22],
  ['fern',1079,1130,40,28],['mossRock',1090,1099,36,29],
  ['mossRock',1621,1617,32,21],['mossRock',1776,1620,30,20],
  ['mossRock',1616,1424,32,21],['mossRock',1783,1430,31,19]
]) prop(key,x,y,w,h,false,'details');
prop('oak',1176,2052,160,154);
prop('willow',678,2029,154,150);
prop('monolith',942,1143,31,53);
prop('monolith',1099,1088,35,57);
for(let n=0;n<12;n++){
  const t=(n+.5)*Math.PI/6,x=Math.round(1616+Math.cos(t)*463),y=Math.round(665+Math.sin(t)*264);
  if(y>865&&Math.abs(x-1648)<172)continue;
  prop('monolith',x,y,36+n%4*4,58+n%3*11,true);
}
for(const [name,x,y,w,h] of [
 ['arena',1648,880,0,0],['boss_spawn',1712,721,0,0],['handoff',1650,729,0,0],['refuge',1920,622,0,0],
 ['recognition',1630,690,0,0],['arena_bounds',1090,388,1050,624],['garden',2118,2010,0,0],
 ['lake',1023,2030,0,0],['bridge',1710,1440,0,0],['ruins',1057,1110,0,0],['entry',1648,2326,0,0],
 ['trail1',1470,2125,0,0],['trail2',1710,1370,0,0],['trail3',1530,1063,0,0]
])marker('marks',name,x,y,w,h);
for(const [name,x,y,w,h] of [
 ['cascade',2490,424,66,99],['cascade',2560,482,39,71],['water_ripples',2520,520,101,75],
 ['water_ripples',567,1890,450,246],['water_ripples',1717,1535,490,128],['mist',1648,2380,290,106],
 ['mist',699,2029,390,105],['mist',1628,880,334,84],['mist',2450,588,385,119],
 ['soulfire',2124,2006,583,300],['soulfire',1066,1110,250,122],['soulfire',1653,667,460,216],
 ['light',2116,1930,195,146],['light',1270,902,175,122],['light',1182,2007,162,146],
 ['mist',913,1880,236,92],['mist',1571,1500,220,86],['soulfire',1016,2036,195,91]
])marker('fx',name,x,y,w,h);
const tile=(id,name,data)=>({id,name,type:'tilelayer',visible:true,opacity:1,x:0,y:0,width:cols,height:rows,data});
const group=(id,name,objects,visible=true)=>({id,name,objects,visible,type:'objectgroup',opacity:1,draworder:'topdown',x:0,y:0});
const terrain={firstgid:1,name:'Sanctum terrain',columns:atlasCols,image:'sanctum-terrain.png',imagewidth:atlas.width,imageheight:atlas.height,
  margin:0,spacing:0,tilewidth:32,tileheight:32,tilecount:atlasTiles};
const props={firstgid:100,name:'Hollow Woods props',columns:0,grid:{orientation:'orthogonal',width:1,height:1},
  tilewidth:256,tileheight:256,tilecount:keys.length,tiles:keys.map((key,id)=>{
    const rel=source.props[key],p=read(rel);
    return {id,image:'../../'+rel,imagewidth:p.width,imageheight:p.height};
  })};
const properties=Object.entries({zoneId:'forgotten_sanctum',worldX:origin.x,worldY:origin.y,renderWidth:W,renderHeight:H,
  provenance:'Terrain atlas repalettes existing Hollow Woods grass and stone; water and reflection tiles drawn for WDN-06. Props retain original PNG sources.'})
  .map(([name,value])=>({name,type:typeof value==='number'?'int':'string',value}));
const map={compressionlevel:-1,height:rows,width:cols,infinite:false,orientation:'orthogonal',renderorder:'right-down',
 type:'map',version:'1.10',tiledversion:'1.11.2',tilewidth:32,tileheight:32,nextlayerid:10,nextobjectid:next,
 properties,tilesets:[terrain,props],layers:[
  tile(1,'Ground',ground),tile(2,'Forest Paths',pathsLayer),tile(3,'Water and Banks',waterLayer),
  tile(4,'Stonework',architecture),group(5,'Ground Details',groups.details),group(6,'Scenery',groups.scenery),
  group(7,'Static Collision',groups.collision,false),group(8,'Sanctum Landmarks',groups.marks,false),group(9,'Sanctum Effects',groups.fx,false)]};
fs.writeFileSync(path.join(dir,'forgotten_sanctum.tmj'),JSON.stringify(map,null,2)+'\n');
fs.writeFileSync(path.join(dir,'ASSET_PROVENANCE.json'),JSON.stringify({
  map:'Hollow Woods WDN-06',terrainGenerator:'scripts/warden/build-forgotten-sanctum.cjs',originalSources:source,
  newAssets:['Water, bank, and reflection pixels in sanctum-terrain.png; new deterministic composition'],
  bounds:{...origin,width:W,height:H},portal:{x:1885,y:-93}
},null,2)+'\n');
console.log(W,H,groups.collision.length,groups.scenery.length,groups.details.length);
