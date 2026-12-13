// Feather adjoining outdoor terrain in world space. Portals and interiors retain authored thresholds.
const fs=require('node:fs'),path=require('path'),{PNG}=require('pngjs');
const index=JSON.parse(fs.readFileSync('reference/tiled/world-reforge/world-layout.json'));
const maps=index.slice(0,8).map(z=>{
 const f=path.join(path.dirname(z.source),z.id+'-landscape.png'),g=PNG.sync.read(fs.readFileSync(f));
 const b={...z.bounds};if(z.id==='bellhollow')b.height=760;
 return {...b,f,g,id:z.id};
});
function join(a,b,axis){
 const other=axis==='x'?'y':'x',length=axis==='x'?'width':'height',span=axis==='x'?'height':'width';
 if(a[axis]+a[length]!==b[axis])return;
 const low=Math.max(a[other],b[other]),high=Math.min(a[other]+a[span],b[other]+b[span]);
 if(low>=high)return;
 const offset=(m,j,i)=>axis==='x'?4*((j-m.y)*m.g.width+i):4*(i*m.g.width+j-m.x);
 for(let j=low;j<high;j++){
 const r=52+Math.round(7*Math.sin((j>>1)*.12)+5*Math.sin((j>>1)*.43));
 for(let i=0;i<r;i++){
 const u=offset(a,j,a[length]-1-i),v=offset(b,j,i);
 const q=.5*(1-i/r)**2;
 for(let k=0;k<3;k++){
 const p=a.g.data[u+k],s=b.g.data[v+k];
 a.g.data[u+k]=Math.round(p*(1-q)+s*q);b.g.data[v+k]=Math.round(s*(1-q)+p*q)
 }
 }
 }
 console.log(a.id,b.id,high-low)
}
for(const a of maps)for(const b of maps)for(const dim of ['x','y'])join(a,b,dim);
for(const m of maps)fs.writeFileSync(m.f,PNG.sync.write(m.g));