import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {assembleLogic,validateCompiledLogic,compileProjectLogic} from '../src/bootstrap-compiler.js';
import {createClientRuntime} from '../src/client-runtime.js';
import {createWorldRuntime,copy,spend,give} from '../src/core.js';
import {createCodeJobs} from '../src/code-jobs.js';
import {basicAgentAction} from '../src/game-code.js';
import {createSqliteStore} from '../src/sqlite-store.js';

const definition={id:'compiled-test',name:'Compiled test',rulesVersion:1,extensionPolicy:{energy:true,items:[],maxGrant:0},gameplay:{text:'Designer-owned gameplay: a community world with legal agent actions.'},adapter:{initial:()=>({regions:[{id:'home',name:'Home'}],entities:[{id:'neighbor',kind:'resident',region:'home',x:5,z:5}],storage:{ore:1}}),join:(w,p)=>{p.stamina=80;},act(w,p,a){if(a.kind==='take'){spend(w.state.storage,{ore:1});give(p.inventory,{ore:1});}else throw Error('Unknown action');},generationContext:()=>({rules:'bounded actions'}),agentKinds:['resident'],agentAct:(w,e,a)=>basicAgentAction(w,e,a)}};
function memory(){let data;return {load:()=>copy(data),save:w=>{data=copy(w);},transaction:fn=>fn(),list:()=>data?[{id:data.id}]:[]};}
async function settled(runtime,world,id){for(let i=0;i<150;i++){const job=runtime.store.load(world).codeJobs[id];if(!['running','queued'].includes(job.status))return job;await new Promise(r=>setTimeout(r,5));}throw Error('Code job timed out');}

test('compiled common modules execute the same mechanics on host and standalone client',()=>{
 const modules=assembleLogic({commonModules:['rest','activity-count']});const result=validateCompiledLogic(definition,modules,[{name:'rest',stamina:50,actions:[{kind:'rest:recover'}],expectedStamina:54,ticks:2,expectedLogic:{'activity-count':{ticks:2}}}]);assert.equal(result.scenarios,1);
});
test('client predicts contested resources then reconciles rejection, duplicates and reconnect receipts',()=>{
 const runtime=createWorldRuntime({definition,store:memory()}),world=runtime.create('A contested inventory'),p=runtime.join(world.id,'Player'),guest=runtime.join(world.id,'Guest'),client=createClientRuntime(definition);client.receive(runtime.view(world.id));
 client.predict('local-take',p.id,{kind:'take'});assert.equal(client.world.players[p.id].inventory.ore,1);runtime.act(world.id,guest.token,'guest-take',{kind:'take'});assert.throws(()=>runtime.act(world.id,p.token,'local-take',{kind:'take'}));client.acknowledge('local-take',0,false);client.receive(runtime.view(world.id));assert.equal(client.world.players[p.id].inventory.ore,undefined);assert.equal(client.world.players[guest.id].inventory.ore,1);
 client.predict('move',p.id,{kind:'move',dx:1,dz:0});runtime.act(world.id,p.token,'move',{kind:'move',dx:1,dz:0});runtime.act(world.id,p.token,'move',{kind:'move',dx:1,dz:0});client.receive(runtime.view(world.id),['move']);assert.equal(client.world.players[p.id].x,4);assert.equal(client.diagnostics.pending,0);assert.equal(client.pendingActions.length,0);
});
test('bootstrap generates executable mechanics, validates designer scenarios and writes compiled artifacts',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-code-compiler-'));try{
 await mkdir(join(root,'game'));await writeFile(join(root,'gameplay.md'),'# Core design\n'+ 'Explore together and rest to recover energy. '.repeat(5));await writeFile(join(root,'game/definition.js'),'export const definition={id:"fixture",rulesVersion:1,adapter:{initial:()=>({regions:[{id:"home"}],entities:[]}),act(){throw Error("Unknown action")}}};');
 await writeFile(join(root,'engine.project.json'),JSON.stringify({logicPolicy:{energy:true},logicChecks:[{name:'generated-rest',stamina:40,actions:[{kind:'breath:recover'}],expectedStamina:43}]}));let captured;
 const harness={capabilities:['logic'],async generate(input){captured=input.context;return {commonModules:['activity-count'],modules:[{id:'breath',actions:['breath:recover'],policy:{energy:true},source:'export function act(ctx,sdk){sdk.energy(3);}'}]};}};
 const compiled=await compileProjectLogic(root,{harness,prompt:'Create a breathing mechanic'});assert.equal(compiled.modules.length,2);assert.ok(captured.gameplay.text.includes('Core design'));assert.equal(JSON.parse(await readFile(join(root,'.bootstrap/logic.json'),'utf8')).verification.scenarios,1);
 const rebuilt=await compileProjectLogic(root);assert.equal(rebuilt.modules[1].id,'breath','Normal rebuild retains generated source');
 await assert.rejects(compileProjectLogic(root,{harness:{capabilities:[]},prompt:'Compile this'}),/advertise/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('behavior generation is staged, authority validates intentions, failures restore fallback',async()=>{
 const runtime=createWorldRuntime({definition,store:memory()}),world=runtime.create('A generated neighbor'),p=runtime.join(world.id,'Host');runtime.online.set(world.id,new Set([p.id]));runtime.mutate(world.id,w=>w.settings.generationEnabled=true);
 const jobs=createCodeJobs({runtime,harness:{capabilities:['behavior'],async generate(){return {source:'export function run(ctx,sdk){sdk.intent({kind:"say",text:"The village is growing"});}'};}}});try{
 const job=jobs.submit(world.id,p.token,{kind:'behavior',target:'neighbor',prompt:'Tell a friendly village story'});assert.equal((await settled(runtime,world.id,job.id)).status,'preview');assert.equal(runtime.store.load(world.id).behaviors,undefined);
 jobs.command(world.id,p.token,{kind:'accept',id:job.id});for(let i=0;i<10;i++)runtime.tick(world.id);assert.equal(runtime.store.load(world.id).state.entities[0].dialogue,'The village is growing');assert.equal(runtime.view(world.id).codeJobs[job.id].context,undefined);
 runtime.mutate(world.id,w=>{w.behaviors.neighbor.code=(assembleLogic({modules:[{id:'x',actions:[],policy:{},source:'export function tick(ctx,sdk){}'}]})[0].code);});for(let i=0;i<30;i++)runtime.tick(world.id);assert.equal(runtime.store.load(world.id).behaviors.neighbor,undefined);
 }finally{await jobs.close();}
});
test('versioned extensions validate, migrate, persist, reconcile in clients and roll back without removing inventory',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-extension-'));let store=createSqliteStore(root),runtime=createWorldRuntime({definition,store}),jobs;try{
 const world=runtime.create('A versioned extension'),p=runtime.join(world.id,'Host'),g=runtime.join(world.id,'Guest');runtime.mutate(world.id,w=>{w.settings.generationEnabled=true;w.players[p.id].inventory.ore=7;});
 jobs=createCodeJobs({runtime,harness:{capabilities:['logic'],async generate(){return {modules:[{id:'breath',actions:['breath:rest'],policy:{energy:true},source:'export function init(ctx,sdk){sdk.set("uses",0);} export function act(ctx,sdk){sdk.energy(3);sdk.set("uses",ctx.module.uses+1);} export function migrate(ctx,sdk){sdk.set("revision",2);}'}],checks:[{name:'new-mechanic',stamina:40,actions:[{kind:'breath:rest'}],expectedStamina:43}]};}}});
 const job=jobs.submit(world.id,p.token,{kind:'rules',prompt:'Add a breathing recovery action'});assert.equal((await settled(runtime,world.id,job.id)).status,'preview');assert.throws(()=>jobs.command(world.id,g.token,{kind:'accept',id:job.id}),/Host/);jobs.command(world.id,p.token,{kind:'accept',id:job.id});assert.equal(store.load(world.id).rulesVersion,2);
 const client=createClientRuntime(definition);client.receive(runtime.view(world.id));client.localAction(p.id,{kind:'breath:rest'});runtime.act(world.id,p.token,'rest',{kind:'breath:rest'});assert.equal(client.world.players[p.id].stamina,store.load(world.id).players[p.id].stamina);assert.equal(store.load(world.id).state.logic.breath.uses,1);
 await jobs.close();jobs=null;store.close();store=createSqliteStore(root);runtime=createWorldRuntime({definition,store});assert.equal(store.load(world.id).rulesVersion,2);assert.equal(store.load(world.id).ruleModules[0].id,'breath');
 jobs=createCodeJobs({runtime,harness:{capabilities:[]}});jobs.command(world.id,p.token,{kind:'rollback'});assert.equal(store.load(world.id).rulesVersion,3);assert.equal(store.load(world.id).players[p.id].inventory.ore,7);assert.throws(()=>runtime.act(world.id,p.token,'old-rest',{kind:'breath:rest'}),/Unknown/);
 }finally{await jobs?.close();store.close();await rm(root,{recursive:true,force:true});}
});
test('invalid, cancelled and stale generated code never becomes active',async()=>{
 const runtime=createWorldRuntime({definition,store:memory()}),world=runtime.create('A code publication boundary'),p=runtime.join(world.id,'Host');runtime.mutate(world.id,w=>w.settings.generationEnabled=true);
 let release;const harness={capabilities:['behavior'],generate:()=>new Promise(resolve=>{release=resolve;})};const jobs=createCodeJobs({runtime,harness});try{
  let job=jobs.submit(world.id,p.token,{kind:'behavior',target:'neighbor',prompt:'Try an illegal reward behavior'});release({source:'export function run(ctx,sdk){sdk.intent({kind:"give",item:"coins",count:999});}'});assert.equal((await settled(runtime,world.id,job.id)).status,'failed');assert.equal(runtime.store.load(world.id).behaviors,undefined);
  job=jobs.submit(world.id,p.token,{kind:'behavior',target:'neighbor',prompt:'A cancelled resident request'});jobs.command(world.id,p.token,{kind:'cancel',id:job.id});release({source:'export function run(ctx,sdk){sdk.intent({kind:"idle"});}'});await new Promise(r=>setTimeout(r,10));assert.equal(runtime.store.load(world.id).codeJobs[job.id].status,'cancelled');assert.equal(runtime.store.load(world.id).codePreviews?.[job.id],undefined);
  job=jobs.submit(world.id,p.token,{kind:'behavior',target:'neighbor',prompt:'An outdated resident request'});runtime.mutate(world.id,w=>w.rulesVersion++);release({source:'export function run(ctx,sdk){sdk.intent({kind:"idle"});}'});assert.equal((await settled(runtime,world.id,job.id)).status,'failed');assert.match(runtime.store.load(world.id).codeJobs[job.id].error,/Rules changed/);
 }finally{await jobs.close();}
});
