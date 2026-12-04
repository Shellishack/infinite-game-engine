import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {WebSocket} from 'ws';
import {createCoopServer} from '../src/co-op-server.js';
import {canonicalOrigins,originAllowed} from '../src/server-security.js';
test('packaged-app origins require an explicit exact allowlist; opaque and file origins stay rejected',()=>{const allowed=canonicalOrigins(['deadledger://app','https://localhost']);assert(originAllowed('deadledger://app','127.0.0.1:8798',allowed));assert(!originAllowed('deadledger://app','127.0.0.1:8798'));assert(!originAllowed('deadledger://other','127.0.0.1:8798',allowed));assert(!originAllowed('null','127.0.0.1:8798',allowed));for(const value of ['file:///','data:text/plain,test','deadledger://app/path','deadledger://user:pass@app'])assert.throws(()=>canonicalOrigins([value]));});
const definition={id:'security',rulesVersion:1,adapter:{initial:()=>({regions:[{id:'home'}],entities:[]}),act(){}}};
test('Express server enforces access keys, exact origins, JSON limits and WS authority',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-secure-')),key='fixture-server-access-key-123456',origin='http://127.0.0.1:5173',service=createCoopServer({definition:{...definition,clientRuleProtocol:2},root,publicDir:root,libraryRoot:join(root,'library'),host:'127.0.0.1',port:0,accessKey:key,allowedOrigins:[origin]});
 try{const address=await service.start(),base=`http://127.0.0.1:${address.port}`;assert.equal(typeof service.app.use,'function');let r=await fetch(base+'/healthz');assert.equal(r.status,200);assert.equal(r.headers.get('x-powered-by'),null);assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  r=await fetch(base+'/api/info');assert.equal(r.status,401);r=await fetch(base+'/api/info',{headers:{Origin:'https://untrusted.invalid',Authorization:'Bearer '+key}});assert.equal(r.status,403);
  r=await fetch(base+'/api/info',{headers:{Origin:origin,Authorization:'Bearer '+key}});assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(JSON.stringify(await r.json()).includes(key),false);
  r=await fetch(base+'/api/worlds',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'text/plain'},body:'{}'});assert.equal(r.status,415);
  r=await fetch(base+'/api/worlds',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({seed:'x'.repeat(20000)})});assert.equal(r.status,413);
  r=await fetch(base+'/api/worlds',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({seed:'A protected local world',name:'Host'})});const session=await r.json();assert.equal(r.status,201);
  const ws=new WebSocket(base.replace('http:','ws:')+'/play',{origin});await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  let message=new Promise(resolve=>ws.once('message',b=>resolve(JSON.parse(b.toString()))));ws.send(JSON.stringify({type:'hello',worldId:session.worldId,token:session.token}));assert.match((await message).message,/access key/);
  message=new Promise(resolve=>ws.once('message',b=>resolve(JSON.parse(b.toString()))));ws.send(JSON.stringify({type:'hello',worldId:session.worldId,token:session.token,serverAccessKey:key}));assert.match((await message).message,/Reload/);message=new Promise(resolve=>ws.once('message',b=>resolve(JSON.parse(b.toString()))));ws.send(JSON.stringify({type:'hello',worldId:session.worldId,token:session.token,serverAccessKey:key,clientRuleProtocol:2}));assert.equal((await message).type,'world');ws.close();
 }finally{await service.close();await rm(root,{recursive:true,force:true});}
});
