// Loopback-only adapter for the exact Worker included in site/_worker.js.
// Reads the existing local credential file into memory; never copies it into site/.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import worker,{issueSession} from './site/_worker.js';
const port=Number(process.env.TEAM_PREVIEW_PORT||8772);
const password=randomBytes(32).toString('hex');
const cookie='typography_team='+await issueSession(password);
const server=http.createServer(async(req,res)=>{
 try{
  const headers=new Headers();
  for(const [key,value] of Object.entries(req.headers))if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(','):value);
  // The private local preview needs no login. This bypass is NOT in the deployable Worker.
  headers.set('cookie',cookie);
  const url=`http://${req.headers.host}${req.url}`;
  if(headers.get('host')!==`127.0.0.1:${port}`&&headers.get('host')!==`localhost:${port}`){res.writeHead(403);res.end();return}
  if(headers.has('origin')&&![`http://127.0.0.1:${port}`,`http://localhost:${port}`].includes(headers.get('origin'))){res.writeHead(403);res.end();return}
  if(req.method==='POST'&&!headers.has('origin'))headers.set('origin',new URL(url).origin);
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>65536){res.writeHead(413);res.end('Input too large');return}chunks.push(chunk)}
  const request=new Request(url,{method:req.method,headers,body:req.method==='POST'?Buffer.concat(chunks):undefined});
  const config=JSON.parse(await readFile(new URL('../../arabic-typography-ai.local.json',import.meta.url),'utf8'));
  const response=await worker.fetch(request,{
   DOUBAO_API_KEY:config.apiKey,
   DOUBAO_MODEL:config.model,
   TEAM_ACCESS_PASSWORD:password,
   ASSETS:{fetch:async()=>new Response(await readFile(new URL('./site/index.html',import.meta.url)),{headers:{'content-type':'text/html; charset=utf-8'}})},
  });
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(503,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'本机预览未配置，请联系维护者；原文已保留'}))}
});
server.listen(port,'127.0.0.1',()=>console.log(`Team preview (same Worker as deploy): http://127.0.0.1:${port}/`));
