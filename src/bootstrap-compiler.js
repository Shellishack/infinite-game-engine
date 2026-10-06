import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,sep,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readGameplay} from './project.js';
import {commonLogic,checkRuleModules,modulesHash} from './game-code.js';
import {createWorldRuntime,copy} from './core.js';
import {createClientRuntime} from './client-runtime.js';

function rule(ok,message){if(!ok)throw new Error(message);}
export function assembleLogic({commonModules=[],modules=[]}={}){
  rule(commonModules.every(id=>Object.hasOwn(commonLogic,id)),'Unknown reusable logic module');
  return checkRuleModules([...commonModules.map(id=>commonLogic[id]),...modules]);
}
export function validateCompiledLogic(definition,modules,checks=[]){
  const def={...definition,logicModules:modules};let saved;
  const store={save:w=>{saved=copy(w);},load:()=>copy(saved),transaction:fn=>fn()};
  const runtime=createWorldRuntime({definition:def,store}),world=runtime.create('Bootstrap compiled logic validation'),p=runtime.join(world.id,'Verifier');
  runtime.online.set(world.id,new Set([p.id]));
  rule(checks.length<=40,'Too many bootstrap scenarios');
  for(const check of checks){rule(check&&Array.isArray(check.actions)&&check.actions.length<=100,'Invalid bootstrap scenario');
    const before=store.load();if(check.stamina!==undefined)before.players[p.id].stamina=check.stamina;store.save(before);
    const client=createClientRuntime(def);const initial=runtime.view(world.id);initial.players[p.id].online=true;client.receive(initial);
    let index=0;for(const action of check.actions){client.localAction(p.id,action);runtime.act(world.id,p.token,`compiler-${check.name||'case'}-${index++}`,action);}
    for(let i=0;i<(check.ticks||0);i++){rule(i<100,'Scenario tick budget');client.localStep(.1);runtime.tick(world.id,.1);}
    const host=runtime.view(world.id),predicted=client.world;
    rule(JSON.stringify(host.state)===JSON.stringify(predicted.state),'Compiled client/server state parity failed');
    const clean=value=>Object.fromEntries(Object.entries(value).filter(([k])=>k!=='online'));
    rule(JSON.stringify(clean(host.players[p.id]))===JSON.stringify(clean(predicted.players[p.id])),'Compiled client/server player parity failed');
    if(check.expectedStamina!==undefined)rule(host.players[p.id].stamina===check.expectedStamina,'Compiled progression assertion failed');
    if(check.expectedLogic)for(const [id,values]of Object.entries(check.expectedLogic))for(const [key,value]of Object.entries(values))rule(host.state.logic?.[id]?.[key]===value,'Compiled module state assertion failed');
  }
  // All compiled init/tick hooks must finish and survive serialization.
  runtime.tick(world.id,.1);rule(!Object.keys(store.load().moduleFaults||{}).length,'Compiled tick failed validation');JSON.stringify(store.load());return {modules:modules.length,scenarios:checks.length,hash:modulesHash(modules)};
}
export async function compileProjectLogic(projectDir,{harness,prompt,signal}={}){
  const root=resolve(projectDir),design=readGameplay(root);let config={};try{config=JSON.parse(await readFile(resolve(root,'engine.project.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  let input={commonModules:config.commonModules||[],modules:[]};
  if(config.logicSource){const path=resolve(root,config.logicSource);rule(path.startsWith(root+sep),'Logic source must stay in project');input={...input,...JSON.parse(await readFile(path,'utf8'))};}
  if(prompt!==undefined){rule(harness?.capabilities.includes('logic'),'Connected harness must advertise logic generation');
    const proposed=await harness.generate({skill:'Compile game logic for the designer. Return {commonModules:[supported IDs],modules:[{id,actions:[namespaced actions],policy:{energy?,items?,maxGrant?},source:JavaScript}], with exported init/act/tick/migrate(ctx,sdk). Code uses bounded loops, JSON snapshots and sdk.require/get/set/energy/spend/give/event only. No imports, globals, asynchronous work, direct snapshot writes or arbitrary calls. Core project rules remain authoritative. Do not request capabilities outside the designer policy.',context:{stage:'bootstrap',gameplay:design,prompt,commonModules:Object.keys(commonLogic),policy:config.logicPolicy||{},checks:config.logicChecks||[]},signal});
    rule(Array.isArray(proposed.modules)&&Array.isArray(proposed.commonModules),'Invalid logic generation response');input=proposed;
    for(const module of input.modules){const policy=module.policy||{},allowed=config.logicPolicy||{};rule(!policy.energy||allowed.energy,'Designer did not permit energy changes');rule(!policy.items?.some(i=>!allowed.items?.includes(i)),'Designer did not permit these items');rule((policy.maxGrant||0)<=(allowed.maxGrant||0),'Designer grant budget exceeded');}
    rule(!input.modules.length||(config.logicChecks||[]).length>0,'Generated mechanics require designer-authored validation scenarios');
  }
  const modules=assembleLogic(input),entry=config.entrypoints?.rules||'game/definition.js';
  const path=resolve(root,entry);rule(path.startsWith(root+sep),'Rules entry must stay in project');const {definition}=await import(pathToFileURL(path).href+'?compiler='+Date.now());rule(definition?.adapter,'Rules entry must export definition');
  const checks=config.logicChecks||[],verification=validateCompiledLogic(definition,modules,checks);
  rule(!signal?.aborted,'Bootstrap compilation cancelled');
  if(prompt!==undefined){const source=config.logicSource||'game/logic/generated.json',path=resolve(root,source);rule(path.startsWith(root+sep),'Generated source must stay in project');await mkdir(dirname(path),{recursive:true});await writeFile(path,JSON.stringify(input,null,2)+'\n');if(!config.logicSource){config.logicSource=source;await writeFile(resolve(root,'engine.project.json'),JSON.stringify(config,null,2)+'\n');}}
  const output={format:'infinite-games-logic',version:1,gameplayHash:design.hash,modules,checks,verification};
  await mkdir(resolve(root,'.bootstrap'),{recursive:true});await writeFile(resolve(root,'.bootstrap/logic.json'),JSON.stringify(output,null,2)+'\n');
  if(prompt!==undefined)await writeFile(resolve(root,'.bootstrap/generated-logic.json'),JSON.stringify(input,null,2)+'\n');
  return output;
}
