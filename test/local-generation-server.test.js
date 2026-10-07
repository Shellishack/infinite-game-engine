import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCoopServer} from '../src/co-op-server.js';
test('standalone generation is authenticated and never imports or changes host saves',async()=>{
  const root=await mkdtemp(join(tmpdir(),'ig-local-generation-'));let server;
  const definition={id:'bridge',name:'Bridge',rulesVersion:1,adapter:{initial:()=>({regions:[{id:'home'}],entities:[],storage:{}}),localGenerationWorld:()=>({regions:[{id:'home'}],entities:[],storage:{}}),validate:content=>assert.deepEqual(content,{id:'forest',name:'Forest'}),publish:(world,content)=>world.state.regions.push(content)}};
  try{
    const accessKey='secret-access-key-with-32-characters';server=createCoopServer({definition,root,publicDir:root,port:0,accessKey,libraryRoot:join(root,'community'),harness:{capabilities:['content'],generate:async()=>({id:'forest',name:'Forest'})}});
    const address=await server.start(),world=server.runtime.create('Host world is independent'),snapshot=server.runtime.store.load(world.id);
    const request={version:1,game:'bridge',rulesVersion:1,contentContract:'bridge/rules-1',target:'forest',seed:'Offline world grows',style:'original',context:{tier:0}};
    const endpoint=`http://127.0.0.1:${address.port}/api/local-generation`;
    const denied=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});assert.equal(denied.status,401);
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessKey},body:JSON.stringify(request)});assert.equal(response.status,200);
    assert.equal((await response.json()).target,'forest');assert.deepEqual(server.runtime.store.load(world.id),snapshot);assert.equal(server.runtime.store.list().length,1);
  }finally{await server?.close();await rm(root,{recursive:true,force:true});}
});
