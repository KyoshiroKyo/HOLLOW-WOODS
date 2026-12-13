const fs=require('fs'),{PNG}=require('pngjs'),path=require('path'),read=f=>JSON.parse(fs.readFileSync(f)),save=(f,m)=>fs.writeFileSync(f,JSON.stringify(m,null,2)+'\n');
const env='public/assets/environment/vigil/',a=PNG.sync.read(fs.readFileSync(env+'architecture.png')),info=read(env+'ARCHITECTURE.json');
const ink={k:'171824',s:'393848',p:'5d6070',v:'7a7165',h:'99917c',m:'352a28',b:'604031',l:'895a3a',a:'d59243',g:'f6d884',r:'84352c',d:'49222b',o:'e45626',w:'fff6a6',t:'346858'};
function stamp(pix,tile,x,y){
 for(let [v,row] of pix.entries())for(let [u,k] of [...row].entries()){
 if(k==='.')continue;const c=ink[k];if(!c)throw Error(k);
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){const X=x+2*u+i,Y=y+2*v+j;if(X>=0&&Y>=0&&X<tile.width&&Y<tile.height)tile.data.writeUInt32BE(parseInt(c+'ff',16),(Y*tile.width+X)*4)}
 }}
function replace(key,pix){const n=info.keys.indexOf(key),x=n%10*32,y=Math.floor(n/10)*32;
 for(let j=0;j<32;j++)a.data.fill(0,4*((y+j)*a.width+x),4*((y+j)*a.width+x+32));stamp(pix,a,x,y)}
for(let [key,c] of [['red','r'],['gold','l'],['green','t'],['flag','r']])replace(key,[
'.......aa.......','..kbbllggllbbk..','...kdddaadddk...','...kcaacccack...','...kcccccacck...','...kcccagccck...','...kccagggcck...','...kcccagccck...','...kccccaccck...','...kcccaaccck...','...kcccdaccck...','...kccddaccck...','...kcdkddccck...','...kdk.kdcdk....','...kk...kdk.....','.........k......'].map(l=>l.replaceAll('c',c)));
replace('fire',['.....kkkkkk.....','....kpvhhvpk....','...kpssspsspk...','..kspvvppvvpsk..','.kspskkkkkkspsk.','.kpvkkkrokkkvpk.','.kskkkroorkkksk.','.kvkorkoagrokvk.','.kpkogroggor kpk.'.replace(' ',''),'.kskoagwgwgoks k.'.replace(' ',''),'.kvkagwggwaakvk.','.kkkkkkkkkkkkkk.','ksvvvppvvvvvppsk','ksspssspssssspsk','kpvppppppvpppppk','kkkkkkkkkkkkkkkk']);
replace('furnace',['kkkkkkkkkkkkkkkk','kblalllllalallbk','kkkkkkkaakkkkkkk','kk....kgak....kk','bk...kadda k...kb'.replace(' ',''),'bk..kaglllbk..kb','lk..kagallbk..kl','lk..kalalabk..kl','bk..kagallbk..kb','bk.klaglllbak.kb','lk.kaaaaaaaak.kl','bkkaaggggggaakkb','bkkkkkkbbkkkkkkb','bk....kagk....kb','bk.....kk.....kb','kk............kk']);
replace('shard',['................','........k.......','.......kgk......','....k..kgak.....','...khkkgakk.....','...kghkghk..k...','...kghkgakkhgk..','..kshakgakhgk...','..kphakgakgak...','..ksphkgagak....','...kspkkahk.....','..kspspkkpskk...','.kspvpppppspsk..','.kkkkkkkkkkkkk..']);
const atlas=PNG.sync.write(a);fs.writeFileSync(env+'architecture.png',atlas);info.sha256=require('crypto').createHash('sha256').update(atlas).digest('hex');info.originalTiles=['red','gold','green','flag','fire','furnace','shard'];save(env+'ARCHITECTURE.json',info);
for(let m of read('reference/tiled/world-reforge/world-layout.json')){
 const f=m.source,t=read(f),layer=t.layers.find(l=>l.name==='Architecture and workstations'),gid=t.tilesets.at(-1).firstgid;
 function put(k,x,y){layer.data[y*t.width+x]=k?gid+info.keys.indexOf(k):0}
 if(m.id==='sub_bell_workshop'){
 for(let l of t.layers)if(l.name==='Scenery'||l.name==='Ground Details')l.objects=l.objects.filter(p=>p.y>128&&!p.name.includes(' wood ')&&!(p.y<230&&p.x<128));
 for(const n of [2,3,4])put('fire',n,2);
 for(const n of [10,11,12])put('furnace',n,2);
 put('anvil',3,4);put('torch',8,9);put('mould',11,4);put('shelf',12,4);
 }
 if(m.id==='sub_root_cellar'){
 const f2=path.join(path.dirname(f),m.id+'-landscape.png'),g=PNG.sync.read(fs.readFileSync(f2));
 const root=(x,y,l,dir,thick,depth)=>{
 for(let q=0;q<l;q++){
 const v=Math.round(y+q*1.4+Math.sin(q/8)*4),u=Math.round(x+dir*q+Math.sin(q/10)*9);
 const r=Math.max(1,Math.ceil(thick*(1-q/l)));
 for(let j=-r;j<=r;j++){if(u+j<0||u+j>=g.width||v<0||v+1>=g.height)continue;let b=(v*g.width+u+j)*4;const c=j===-r||j===r?0x201d1cff:j<-r/2?0x805b3aff:j>0?0x3e2b22ff:0x60472eff;g.data.writeUInt32BE(c,b);g.data.writeUInt32BE(c,b+g.width*4)}
 if(depth&&q===Math.floor(l*.4))root(u,v,l*.65,-dir*.67,r*.72,depth-1)
 }};
 root(39,1,122,.69,14,2);root(590,2,126,-.83,16,2);root(153,0,83,.47,11,1);root(422,0,98,-.8,12,2);
 fs.writeFileSync(f2,PNG.sync.write(g));
 for(let l of t.layers)if(l.name==='Ground Details')l.objects=l.objects.filter(p=>!p.name.includes(' wood '));
 }
 if(m.mode==='DRAFT'&&['veil_origin_cavern','sunken_crypt_ruins'].includes(m.id)){
 const set=t.tilesets.find(s=>s.tiles),bad=set.tiles.find(o=>o.image.includes('tangled_roots'));
 for(let l of t.layers)if(l.name==='Scenery'||l.name==='Ground Details'){
 l.objects=l.objects.filter(o=>{if(o.gid!==bad.id+set.firstgid)return true;
 let x=Math.floor((o.x+o.width/2)/32),y=Math.floor((o.y-18)/32);if(x>=0&&x<t.width&&y>=0&&y<t.height)put(m.id==='veil_origin_cavern'?'shard':'broken',x,y);return false})
 }}
 save(f,t)
}
