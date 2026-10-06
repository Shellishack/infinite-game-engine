import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWorldRuntime} from '../src/core.js';
import {createSqliteStore} from '../src/sqlite-store.js';
import {createCommunityRuntime} from '../src/community-runtime.js';
import {createCommunityStore,packageId,validateChunkPackage} from '../src/community-store.js';
import {createCommunityServer} from '../src/community-server.js';
import {createJobManager} from '../src/jobs.js';
import {PNG} from 'pngjs';
import {validateMedia} from '../src/media.js';
const definition={id:'test-game',rulesVersion:1,contentContract:'test-v1',skill:'bounded content',gameplay:{text:'A core gameplay contract',hash:'a'.repeat(64)},adapter:{initial:()=>({regions:[{id:'home',name:'Home'}],entities:[],tier:0,storage:{coins:20}}),generationContext:()=>({allowed:['region']}),exportChunk:()=>({id:'home',name:'Shared place',description:'A storyteller’s new beginning.'}),validate(c,w){assert.ok(c&&typeof c.name==='string'&&c.description.length>10);assert.ok(!w.state.regions.some(r=>r.id===c.id));},publish(w,c){w.state.regions.push({id:c.id,name:c.name,tier:0});}}};
test('publish, cache and import preserve progression and skip model calls',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-community-')),store=createSqliteStore(join(root,'worlds')),runtime=createWorldRuntime({definition,store}),community=createCommunityRuntime({runtime,root:join(root,'data'),publicDir:root,libraryRoot:join(root,'library')});let jobs;
 try{
  const source=runtime.create('A shared story seed'),author=runtime.join(source.id,'Author'),recipient=runtime.create('A separate recipient seed'),host=runtime.join(recipient.id,'Recipient');
  runtime.mutate(recipient.id,w=>{w.players[host.id].inventory={coins:7};w.state.tier=2;w.state.collision={home:[[4,3],[5,3]]};});
  const bundle=await community.exportPackage(source.id,author.token,'home',{title:'Lantern crossing',description:'A new story shared with other players.',author:'Story maker',license:'CC-BY-4.0',tags:['story']},{includeMedia:false,includeNotes:true});
  const serialized=JSON.stringify(bundle);assert.equal(serialized.includes(author.token),false);assert.equal(serialized.includes(source.id),false);assert.equal(bundle.payload.content.id,'home');
  await community.publish(source.id,author.token,bundle);assert.equal((await community.list('Lantern')).length,1);assert.equal((await community.list('%')).length,0);
  const preview=await community.preview(recipient.id,host.token,bundle.id);assert.equal(preview.compatible,true);
  const imported=await community.importPackage(recipient.id,host.token,bundle.id);assert.equal(imported.status,'imported');assert.deepEqual(store.load(recipient.id).players[host.id].inventory,{coins:7});assert.equal(store.load(recipient.id).state.tier,2);
  const entrance=store.load(recipient.id).state.entities.find(e=>e.destination===imported.regionId);assert.equal(entrance.x,2,'Entrance avoids occupied arrival-path cells');
  await community.importPackage(recipient.id,host.token,bundle.id);assert.equal(store.load(recipient.id).state.regions.length,2,'Import should deduplicate');
  let calls=0;jobs=createJobManager({runtime,community,root:join(root,'data'),harness:{capabilities:['content'],async generate(){calls++;throw Error('Should not generate');}}});runtime.mutate(recipient.id,w=>{w.settings.communityReuse=true;w.settings.generationEnabled=false;});const job=jobs.submit(recipient.id,host.token,'content','next-chunk');
  for(let i=0;i<100&&store.load(recipient.id).jobs[job.id].status!=='complete';i++)await new Promise(r=>setTimeout(r,10));assert.equal(store.load(recipient.id).jobs[job.id].status,'complete');assert.equal(store.load(recipient.id).jobs[job.id].source,'community');assert.equal(calls,0);
  assert.ok(store.load(recipient.id).state.entities.some(e=>e.kind==='portal'&&e.destination==='next-chunk'),'Automatically reused content is reachable');
  const guest=runtime.join(recipient.id,'Guest');await assert.rejects(community.importPackage(recipient.id,guest.token,bundle.id),/host/);
 }finally{await jobs?.close();community.close();store.close();await rm(root,{recursive:true,force:true});}
});
test('private fields, forged hashes and incompatible content are rejected',async()=>{
 const payload={metadata:{title:'A story',description:'',author:'A',license:'MIT',tags:[]},compatibility:{gameId:'test-game',rulesVersion:1,contentContract:'test-v1',gameplayHash:'a'.repeat(64)},content:{id:'home',name:'Shared',description:'A valid description.',players:{token:'secret'}}};
 await assert.rejects(validateChunkPackage({format:'infinite-games-chunk',version:1,id:packageId(payload),payload}),/private/);delete payload.content.players;
 await assert.rejects(validateChunkPackage({format:'infinite-games-chunk',version:1,id:'b'.repeat(64),payload}),/integrity/);
});
test('remote library requires a publisher token and serves validated downloads',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-depot-')),service=createCommunityServer({root,port:0,host:'127.0.0.1',publishToken:'test-publisher'});try{const address=await service.start(),base=`http://127.0.0.1:${address.port}`;
 const payload={metadata:{title:'Remote story',description:'A story package.',author:'Creator',license:'MIT',tags:[]},compatibility:{gameId:'test-game',rulesVersion:1,contentContract:'test-v1',gameplayHash:'a'.repeat(64)},content:{id:'remote',name:'Place',description:'A new remote region.'}},bundle={format:'infinite-games-chunk',version:1,id:packageId(payload),payload};
 let response=await fetch(base+'/api/library/packages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(bundle)});assert.equal(response.status,401);
 response=await fetch(base+'/api/library/packages',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer test-publisher'},body:JSON.stringify(bundle)});assert.equal(response.status,201);
 const downloaded=await(await fetch(base+'/api/library/packages/'+bundle.id)).json();assert.equal(downloaded.id,bundle.id);assert.equal((await(await fetch(base+'/api/library')).json()).length,1);
 }finally{await service.close();await rm(root,{recursive:true,force:true});}
});
test('art-only community reuse stages a validated pack and preserves world state',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-library-art-')),store=createSqliteStore(join(root,'worlds')),runtime=createWorldRuntime({definition,store}),community=createCommunityRuntime({runtime,root:join(root,'data'),publicDir:root,libraryRoot:join(root,'library')});let jobs;
 try{const world=runtime.create('A community art seed'),host=runtime.join(world.id,'Host'),input={slot:'terrain',role:'image',views:['2d'],base64:PNG.sync.write(new PNG({width:2,height:2})).toString('base64')},decoded=await validateMedia(input);
 const payload={metadata:{title:'Shared palette',description:'An original terrain pack.',author:'Artist',license:'MIT',tags:[]},compatibility:{gameId:definition.id,rulesVersion:1,contentContract:'test-v1',gameplayHash:'a'.repeat(64)},assets:{style:'painted',palette:['#123456','#234567','#345678','#456789'],resources:[{...input,hash:decoded.hash,format:decoded.format,bytes:decoded.bytes.length}]}};const bundle={format:'infinite-games-chunk',version:1,id:packageId(payload),payload};await community.publish(world.id,host.token,bundle);
 const before=store.load(world.id).state,result=await community.importPackage(world.id,host.token,bundle.id,'home');assert.equal(result.status,'preview');assert.deepEqual(store.load(world.id).state,before);assert.equal(store.load(world.id).chunks.home.packId,'authored-original');
 jobs=createJobManager({runtime,root:join(root,'data'),harness:{capabilities:[]}});jobs.command(world.id,host.token,{kind:'accept',chunk:'home'});assert.equal(store.load(world.id).chunks.home.packId,'community-'+bundle.id);assert.deepEqual(store.load(world.id).state,before);
 jobs.command(world.id,host.token,{kind:'rollback',chunk:'home'});assert.equal(store.load(world.id).chunks.home.packId,'authored-original');
 }finally{await jobs?.close();community.close();store.close();await rm(root,{recursive:true,force:true});}
});
