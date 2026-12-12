import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import path from 'node:path';
const types={'.json':'application/json','.tmj':'application/json','.webm':'video/webm','.html':'text/html; charset=utf-8',
  '.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml',
  '.jpg':'image/jpeg','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav'};
export async function serve(folder){
  const root=path.resolve(folder);
  const server=createServer((req,res)=>{
    try{
      if(req.url==='/favicon.ico'){res.writeHead(204).end();return;}
      const route=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      let file=path.resolve(root,'.'+route);
      if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
      if(statSync(file).isDirectory())file=path.join(file,'index.html');
      const stat=statSync(file);
      if(!stat.isFile()){res.writeHead(404).end();return;}
      res.setHeader('Content-Type',types[path.extname(file).toLowerCase()]??'application/octet-stream');
      res.setHeader('Content-Length',stat.size);
      if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res);
    }catch{res.writeHead(404).end();}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}
