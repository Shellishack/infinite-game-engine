import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {timingSafeEqual} from 'node:crypto';
import {createCommunityStore,MAX_PACKAGE_BYTES} from './community-store.js';
export function createCommunityServer({root=resolve(import.meta.dirname,'../.community'),port=8797,host='127.0.0.1',publishToken}={}){
 const store=createCommunityStore(root),send=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 function authorized(req){if(!publishToken)return false;const value=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+publishToken);return value.length===expected.length&&timingSafeEqual(value,expected);}
 const server=createServer(async(req,res)=>{try{if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)throw new Error('Origin not allowed');const url=new URL(req.url,'http://localhost');
  if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/community')){const html=await readFile(resolve(import.meta.dirname,'../community/library.html'));res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'});return res.end(html);}
  if(req.method==='GET'&&url.pathname==='/api/library')return send(res,200,store.list({game:url.searchParams.get('game')||'',query:url.searchParams.get('query')||''}));
  const match=url.pathname.match(/^\/api\/library\/packages\/([a-f0-9]{64})$/);if(match&&req.method==='GET')return send(res,200,await store.get(match[1],{count:true}));
  if(req.method==='POST'&&url.pathname==='/api/library/packages'){if(!authorized(req))return send(res,401,{error:'A configured publisher token is required'});let body='',size=0;for await(const part of req){size+=part.length;if(size>MAX_PACKAGE_BYTES)throw new Error('Package too large');body+=part.toString();}const id=await store.put(JSON.parse(body));return send(res,201,{id});}
  return send(res,404,{error:'Not found'});
 }catch(error){send(res,400,{error:error.message});}});
 return{server,store,start:()=>new Promise((done,reject)=>{server.once('error',reject);server.listen(port,host,()=>done(server.address()));}),close:()=>new Promise(done=>server.close(()=>{store.close();done();}))};
}
