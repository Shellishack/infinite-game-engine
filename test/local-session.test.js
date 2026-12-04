import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalSessionTransport} from '../src/local-session.js';
import {createMemoryWorldStore} from '../src/local-store.js';
import {createWorldRuntime,spend,give} from '../src/core.js';
import {createLocalGenerationService,readContentEnvelope} from '../src/local-generation.js';
import {codeHash} from '../src/code-runtime.js';

const definition={id:'local-test',name:'Local test',rulesVersion:1,adapter:{
  initial:()=>({regions:[{id:'home',name:'Home'}],entities:[],storage:{ore:2}}),
  act(w,p,a){assert.equal(a.kind,'take');spend(w.state.storage,{ore:1});give(p.inventory,{ore:1});},
  generationContext:()=>({tier:0}),localGenerationWorld:()=>({regions:[{id:'home',name:'Home'}],entities:[],storage:{ore:2}}),
  validate(content){assert.match(content.id,/^[a-z0-9-]+$/);assert.equal(typeof content.name,'string');assert.deepEqual(Object.keys(content).sort(),['id','name']);},
  publish(world,content){world.state.regions.push(content);},
}};
function persistence(){let worlds=[];return {list:async()=>structuredClone(worlds),commit:async next=>{worlds=structuredClone(next);},resource:async()=>null,saveResource:async()=>{},close(){}};}
test('generation response streaming has a bounded content budget',async()=>{
  await assert.rejects(readContentEnvelope(new Response('x'.repeat(2*1024*1024))),/limit/);
  assert.deepEqual(await readContentEnvelope(new Response('{"content":"bounded"}')),{content:'bounded'});
});
test('packaged bootstrap content plays offline only with its matching candidate acceptance receipt',async()=>{
  const content={id:'forest',name:'Forest'},offlineDefinition={...definition,verificationProfile:{suite:'test'},bootstrapCandidates:{forest:content}};
  const disk=persistence(),local=await createLocalSessionTransport({definition:offlineDefinition,persistence:disk,generation:async()=>{throw Error('Must not contact the server for bootstrap content');}});
  const session=await local.start('Pre-generated offline content','Player');await local.resume(session);await local.send({type:'generate',kind:'content',target:'forest'});
  assert.equal(local.snapshot().state.regions.length,1);assert.equal(Object.values(local.snapshot().jobs)[0].status,'pending');
  offlineDefinition.bootstrapCandidateVerification={forest:{passed:true,suite:'test',hash:codeHash(content)}};
  await local.retryGeneration();assert.equal(local.snapshot().state.regions.length,2);assert.equal(local.snapshot().id,session.worldId);await local.close();
});
test('local authority matches host rules; receipts and inventory survive restart',async()=>{
  const disk=persistence();let local=await createLocalSessionTransport({definition,persistence:disk});
  const session=await local.start('Offline test world','Player');await local.resume(session);
  await local.act('take-once',{kind:'take'});await local.act('take-once',{kind:'take'});
  assert.equal(local.snapshot().players[session.playerId].inventory.ore,1);
  const host=createWorldRuntime({definition,store:createMemoryWorldStore()});const world=host.create('Offline test world'),player=host.join(world.id,'Player');
  host.act(world.id,player.token,'take-once',{kind:'take'});assert.deepEqual(local.snapshot().state.storage,host.view(world.id).state.storage);
  await local.close();local=await createLocalSessionTransport({definition,persistence:disk});await local.resume(session);
  assert.equal(local.snapshot().players[session.playerId].inventory.ore,1);
  await local.act('take-twice',{kind:'take'});await assert.rejects(local.act('illegal',{kind:'take'}),/Need/);
  assert.equal(local.snapshot().state.storage.ore,0);await local.close();
});
test('failed durable commit rolls back actions and receipt before acknowledgement',async()=>{
  const disk=persistence(),local=await createLocalSessionTransport({definition,persistence:disk});const session=await local.start('Interrupted save test','Player');await local.resume(session);
  const commit=disk.commit;disk.commit=async()=>{throw Error('Quota exceeded');};
  await assert.rejects(local.act('take',{kind:'take'}),/Quota/);assert.equal(local.snapshot().state.storage.ore,2);
  disk.commit=commit;await local.act('take',{kind:'take'});assert.equal(local.snapshot().state.storage.ore,1);await local.close();
});
test('pending remote generation survives restart and extends the same local world',async()=>{
  const disk=persistence();let local=await createLocalSessionTransport({definition,persistence:disk,generation:async()=>{throw Error('Offline');}});
  const session=await local.start('Infinite offline frontier','Player');await local.resume(session);
  await local.act('enable',{kind:'settings',style:'original',enabled:true});
  await local.send({type:'generate',kind:'content',target:'forest'});assert.equal(Object.values(local.snapshot().jobs)[0].status,'pending');await local.close();
  const generate=createLocalGenerationService({definition,harness:{capabilities:['content'],generate:async()=>({id:'forest',name:'Forest'})}});
  local=await createLocalSessionTransport({definition,persistence:disk,generation:generate});await local.resume(session);await local.retryGeneration();
  assert.equal(local.snapshot().id,session.worldId);assert.equal(local.snapshot().state.regions.length,2);assert.equal(Object.values(local.snapshot().jobs)[0].status,'complete');await local.close();
});
test('invalid generation, executable fields, oversized context and failed acceptance do not publish',async()=>{
  const generate=createLocalGenerationService({definition,harness:{capabilities:['content'],generate:async()=>({id:'forest',name:'Forest'})}});
  const request={version:1,game:definition.id,rulesVersion:1,contentContract:'local-test/rules-1',target:'forest',seed:'Infinite world test',style:'original',context:{tier:0}};
  await assert.rejects(generate({...request,context:{text:'x'.repeat(1024*1024)}}),/1 MiB/);
  await assert.rejects(generate({...request,ruleModules:[]}),/Unexpected/);
  const gated=createLocalGenerationService({definition:{...definition,verificationProfile:{suite:'test'}},harness:{capabilities:['content'],generate:async()=>({id:'forest',name:'Forest'})},verifyCandidate:async()=>({passed:false})});
  await assert.rejects(gated(request),/acceptance/);
  const disk=persistence(),local=await createLocalSessionTransport({definition,persistence:disk,generation:async input=>({...await generate(input),rulesVersion:2})});
  const saved=await local.start('Infinite world test','Player');await local.resume(saved);await local.act('enable',{kind:'settings',style:'original',enabled:true});await local.send({type:'generate',kind:'content',target:'forest'});
  assert.equal(local.snapshot().state.regions.length,1);assert.equal(Object.values(local.snapshot().jobs)[0].status,'pending');await local.close();
});
