import {randomUUID} from 'node:crypto';
import {copy,requireRule as rule,log} from './core.js';
import {compileCode} from './code-runtime.js';
import {behaviorSnapshot,behaviorIntentions,checkRuleModules,migrateGameCode,modulesHash} from './game-code.js';
import {validateCompiledLogic} from './bootstrap-compiler.js';

export function createCodeJobs({runtime,harness,verifyCandidate}){
  const active=new Map();let closing=false;const {definition,store}=runtime;
  for(const row of store.list()){if(row.game&&row.game!==definition.id)continue;const w=store.load(row.id);if(w.game!==definition.id)continue;for(const j of Object.values(w.codeJobs||{}))if(['queued','running'].includes(j.status)){j.status='interrupted';j.error='Host restarted';}store.save(w);}
  function host(world,token){rule(Object.values(world.players).some(p=>p.host&&p.token===token),'Host only');}
  function previewResult(world,job,output){
    rule(world.rulesVersion===job.baseVersion,'Rules changed during generation');
    if(job.kind==='behavior'){
      const agent=world.state.entities.find(e=>e.id===job.target);rule(agent&&definition.adapter.agentKinds?.includes(agent.kind),'Unsupported behavior target');rule((agent.behaviorId||null)===job.previousBehavior,'Behavior target changed');
      const code=compileCode(output.source,{kind:'behavior'}),intentions=behaviorIntentions(code,behaviorSnapshot(world,agent));
      const candidate=copy(world),subject=candidate.state.entities.find(e=>e.id===job.target);for(const intent of intentions)definition.adapter.agentAct(candidate,subject,intent);
      return {kind:'behavior',code,target:job.target,baseVersion:job.baseVersion,previousBehavior:job.previousBehavior};
    }
    rule(modulesHash(world.ruleModules||definition.logicModules||[])===job.baseHash,'Logic changed during generation');
    const modules=checkRuleModules(output.modules);rule(modules.length>0,'Extension needs compiled modules');
    const policy=definition.extensionPolicy||{};
    for(const module of modules){rule(!module.policy.energy||policy.energy,'Energy extension is not permitted');rule(!module.policy.items?.some(i=>!policy.items?.includes(i)),'Extension item capability rejected');rule((module.policy.maxGrant||0)<=(policy.maxGrant||0),'Extension grant budget exceeded');}
    const prior=world.ruleModules||definition.logicModules||[],merged=[...prior.filter(m=>!modules.some(n=>n.id===m.id)),...modules];
    rule(merged.length<=16,'Extension module budget');rule(Array.isArray(output.checks)&&output.checks.length>0,'Extension must include validation scenarios');
    const verification=validateCompiledLogic(definition,merged,[...(definition.logicChecks||[]),...output.checks]);
    const candidate=copy(world);migrateGameCode(candidate,merged);
    return {kind:'rules',modules:merged,baseVersion:job.baseVersion,baseHash:job.baseHash,nextVersion:job.baseVersion+1,verification};
  }
  function submit(worldId,token,{kind,target,prompt}){
    rule(!closing,'Code jobs are closed');rule(['behavior','rules'].includes(kind),'Invalid code job');rule(typeof prompt==='string'&&prompt.trim().length>=8&&prompt.length<=2000,'Describe the requested behavior or rule extension');
    if(kind==='rules')target='rules';
    const capability=kind==='rules'?'logic':'behavior';rule(harness.capabilities.includes(capability),'Harness cannot generate this code capability');
    let job;runtime.mutate(worldId,w=>{host(w,token);rule(w.settings.generationEnabled,'Enable connected harness first');w.codeJobs??={};
      rule(Object.keys(w.codeJobs).length<30&&[...active.keys()].filter(k=>k.startsWith(worldId+':')).length<2,'Code generation budget reached');
      const agent=kind==='behavior'?w.state.entities.find(e=>e.id===target):null;if(kind==='behavior')rule(agent&&definition.adapter.agentKinds?.includes(agent.kind),'Select a supported agent');
      rule(!Object.values(w.codeJobs).some(j=>j.kind===kind&&j.target===target&&['queued','running','preview'].includes(j.status)),'Code request already pending');
      job={id:randomUUID(),kind,target:target||'rules',status:'queued',baseVersion:w.rulesVersion,baseHash:modulesHash(w.ruleModules||definition.logicModules||[]),previousBehavior:agent?.behaviorId||null,context:{stage:kind==='rules'?'versioned-extension':'agent-behavior',gameplay:definition.gameplay,prompt,game:definition.id,rulesVersion:w.rulesVersion,policy:definition.extensionPolicy||{},state:agent?behaviorSnapshot(w,agent):definition.adapter.generationContext(w,'extension'),modules:(w.ruleModules||definition.logicModules||[]).map(m=>({id:m.id,actions:m.actions}))}};w.codeJobs[job.id]=job;
    });void execute(worldId,job.id);return {id:job.id,status:job.status};
  }
  async function execute(worldId,id){const controller=new AbortController(),key=worldId+':'+id;active.set(key,controller);try{
    let job;runtime.mutate(worldId,w=>{job=copy(w.codeJobs[id]);rule(job.status==='queued','Code job no longer queued');w.codeJobs[id].status='running';});
    const skill=job.kind==='behavior'?'Return {source:JavaScript}. Only export function run(ctx,sdk). ctx has agent/neighbors/players/story. Use sdk.intent({kind:"idle"|"move"|"say",dx?,dz?,text?}). No ambient globals, imports, direct mutation, async, executable rewards, or other calls except sdk.intent and deterministic Math.':'Return {modules:[{id,actions:[namespaced names],policy:{energy?,items?,maxGrant?},source:JavaScript}],checks:[{name,stamina?,actions:[legal actions],expectedStamina?,expectedLogic?,ticks?}]}. Only exported init/act/tick/migrate(ctx,sdk), JSON reads, bounded loops and sdk.require/get/set/energy/spend/give/event. Obey the designer capability policy. Existing game rules remain authoritative.';
    const output=await harness.generate({skill,context:copy(job.context),signal:controller.signal});let verification;
    if(verifyCandidate){const candidate=copy(store.load(worldId)),preview=previewResult(candidate,job,output);if(preview.kind==='rules'){migrateGameCode(candidate,preview.modules);candidate.rulesVersion=preview.nextVersion;}else{candidate.behaviors??={};candidate.behaviors[preview.target]={id,code:preview.code,failures:0};candidate.state.entities.find(e=>e.id===preview.target).behaviorId=id;}verification=await verifyCandidate({world:candidate,signal:controller.signal});}
    if(verifyCandidate)rule(verification?.passed===true,'End-to-end verification failed');
    runtime.mutate(worldId,w=>{rule(!controller.signal.aborted&&w.codeJobs[id].status==='running','Code job cancelled');const preview=previewResult(w,job,output);if(verification){preview.endToEnd=verification;w.codeJobs[id].endToEnd=verification;}w.codePreviews??={};w.codePreviews[id]=preview;w.codeJobs[id].status='preview';delete w.codeJobs[id].context;});
  }catch(error){runtime.mutate(worldId,w=>{if(w.codeJobs[id].status!=='cancelled'){w.codeJobs[id].status=controller.signal.aborted?'cancelled':'failed';w.codeJobs[id].error=error.message.slice(0,300);}delete w.codeJobs[id].context;});}finally{active.delete(key);}}
  function command(worldId,token,{kind,id}){runtime.mutate(worldId,w=>{host(w,token);const job=w.codeJobs?.[id];
    if(kind==='cancel'){rule(job&&['queued','running','preview'].includes(job.status),'Code job cannot be cancelled');job.status='cancelled';delete w.codePreviews?.[id];active.get(worldId+':'+id)?.abort();return;}
    if(kind==='rollback'){
      const previous=w.extensionBackups?.pop();rule(previous,'No prior rules revision');const next=w.rulesVersion+1;w.ruleModules=previous.modules;w.state.logic=previous.logic;w.rulesVersion=next;log(w,`Restored prior modules as rules revision ${next}.`);return;
    }
    rule(kind==='accept'&&job?.status==='preview','Code preview required');const preview=w.codePreviews[id];rule(preview&&w.rulesVersion===preview.baseVersion,'Code preview is stale');
    if(preview.kind==='behavior'){const agent=w.state.entities.find(e=>e.id===preview.target);rule(agent&&(agent.behaviorId||null)===preview.previousBehavior,'Agent changed before acceptance');w.behaviors??={};w.behaviors[agent.id]={id,code:preview.code,failures:0};agent.behaviorId=id;}
    else{rule(modulesHash(w.ruleModules||definition.logicModules||[])===preview.baseHash,'Rule modules changed before acceptance');w.extensionBackups??=[];w.extensionBackups.push({modules:copy(w.ruleModules||definition.logicModules||[]),logic:copy(w.state.logic||{})});if(w.extensionBackups.length>5)w.extensionBackups.shift();migrateGameCode(w,preview.modules);w.rulesVersion=preview.nextVersion;log(w,`Activated rules revision ${w.rulesVersion}.`);}
    job.status='complete';delete w.codePreviews[id];
  });}
  return {submit,command,async close(){closing=true;for(const controller of active.values())controller.abort();while(active.size)await new Promise(r=>setTimeout(r,10));}};
}
