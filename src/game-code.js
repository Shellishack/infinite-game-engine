import {compileCode,executeCode,codeHash} from './code-runtime.js';
import {copy,requireRule as rule,spend,give,log} from './core.js';

export const commonLogic = {
  rest:{id:'rest',contextScope:'module',actions:['rest:recover'],policy:{energy:true},source:'export function act(ctx, sdk) { if (ctx.player.stamina >= 100) { sdk.require(false, "Energy is already full"); } sdk.energy(4); }'},
  'activity-count':{id:'activity-count',contextScope:'module',actions:[],policy:{},source:'export function init(ctx, sdk) { sdk.set("ticks", 0); } export function tick(ctx, sdk) { sdk.set("ticks", ctx.module.ticks + 1); }'},
};
const key=k=>typeof k==='string'&&/^[a-z][a-zA-Z0-9-]{0,39}$/.test(k)&&!['constructor','prototype','__proto__'].includes(k);
export function compileRuleModule(input){
  rule(input&&key(input.id)&&/^[a-z][a-z0-9-]{0,39}$/.test(input.id),'Invalid logic module ID');
  rule(Array.isArray(input.actions)&&input.actions.length<=16&&input.actions.every(a=>typeof a==='string'&&a.startsWith(input.id+':')&&/^[a-z0-9:-]{1,80}$/.test(a)),'Module actions must be namespaced');
  const policy=input.policy||{};rule(Object.keys(policy).every(k=>['energy','items','maxGrant'].includes(k)),'Unknown module capability');
  rule(policy.energy===undefined||typeof policy.energy==='boolean','Invalid energy capability');
  rule(!policy.items||Array.isArray(policy.items)&&policy.items.length<=40&&policy.items.every(key),'Invalid item policy');
  rule(policy.maxGrant===undefined||Number.isInteger(policy.maxGrant)&&policy.maxGrant>=0&&policy.maxGrant<=10,'Invalid grant budget');
  const code=compileCode(input.source,{kind:'rules'});rule(input.contextScope===undefined||['module','world'].includes(input.contextScope),'Invalid module context scope');return {id:input.id,actions:[...input.actions],policy:copy(policy),contextScope:input.contextScope||'world',code};
}
export function checkRuleModules(modules){rule(Array.isArray(modules)&&modules.length<=16,'Too many logic modules');const ids=new Set();return modules.map(m=>{const checked=compileRuleModule({...m,source:m.source??m.code?.source});rule(!ids.has(checked.id),'Duplicate logic module');ids.add(checked.id);return checked;});}
export const ruleModules=(world,definition)=>world.ruleModules||definition.logicModules||[];
function runModule(module,hook,world,player,action,seconds=0){
  world.state.logic??={};const values=copy(world.state.logic[module.id]||{}),draft=player?copy(player):null,events=[];
  const context={tick:world.tick,seconds,state:module.contextScope==='module'?{game:world.game,rulesVersion:world.rulesVersion}:world.state,module:copy(values),player:player?Object.fromEntries(Object.entries(player).filter(([k])=>k!=='token')):null,action:action||null};
  let grants=0;
  const sdk={
    require:(condition,message)=>rule(condition,typeof message==='string'?message.slice(0,200):'Module action rejected'),
    get:k=>{rule(key(k),'Invalid module key');return values[k]??null;},
    set:(k,v)=>{rule(key(k)&&JSON.stringify(v).length<=2000,'Invalid module value');rule(Object.keys(values).length<64||Object.hasOwn(values,k),'Module state limit');values[k]=copy(v);},
    energy:amount=>{rule(draft&&module.policy.energy&&Number.isFinite(amount)&&Math.abs(amount)<=10,'Energy capability rejected');draft.stamina=Math.max(0,Math.min(100,draft.stamina+amount));},
    spend:(item,count)=>{rule(draft&&module.policy.items?.includes(item)&&Number.isInteger(count)&&count>0&&count<=10,'Spend capability rejected');spend(draft.inventory,{[item]:count});},
    give:(item,count)=>{rule(draft&&module.policy.items?.includes(item)&&Number.isInteger(count)&&count>0&&(grants+=count)<=(module.policy.maxGrant||0),'Grant capability rejected');give(draft.inventory,{[item]:count});},
    event:message=>{rule(typeof message==='string'&&message.length<=200,'Invalid module event');events.push(message);},
  };
  executeCode(module.code,hook,context,sdk);
  world.state.logic[module.id]=values;if(player){player.stamina=draft.stamina;player.inventory=draft.inventory;}for(const message of events)log(world,message);
}
export function initializeGameCode(world,definition){for(const module of ruleModules(world,definition))if(!Object.hasOwn(world.state.logic||{},module.id))runModule(module,'init',world);}
export function generatedAction(world,definition,player,action){const module=ruleModules(world,definition).find(m=>m.actions.includes(action.kind));if(!module)return false;rule(!player.downed,'You need revival');runModule(module,'act',world,player,action);return true;}
export function generatedTick(world,definition,seconds){for(const module of ruleModules(world,definition)){
  if(world.moduleFaults?.[module.id]?.disabled)continue;
  try{runModule(module,'tick',world,null,null,seconds);}catch(error){world.moduleFaults??={};const previous=world.moduleFaults[module.id];world.moduleFaults[module.id]={failures:(previous?.failures||0)+1,error:error.message.slice(0,200)};if(world.moduleFaults[module.id].failures>=3){world.moduleFaults[module.id].disabled=true;log(world,`Disabled faulty tick hook: ${module.id}.`);}}
}}
export function migrateGameCode(world,modules){world.state.logic??={};for(const module of modules){const previous=world.state.logic[module.id];if(!previous)runModule(module,'init',world);runModule(module,'migrate',world);}world.ruleModules=copy(modules);}

export function behaviorSnapshot(world,agent){return {tick:world.tick,agent:Object.fromEntries(Object.entries(agent).filter(([k])=>!['behaviorId'].includes(k))),neighbors:world.state.entities.filter(e=>e.region===agent.region&&Math.hypot(e.x-agent.x,e.z-agent.z)<=8).slice(0,40).map(e=>({id:e.id,kind:e.kind,x:e.x,z:e.z})),players:Object.values(world.players).filter(p=>p.region===agent.region).map(p=>({id:p.id,x:p.x,z:p.z,hp:p.hp,downed:!!p.downed})),story:{day:world.state.day??0,time:world.state.time??0}};}
export function behaviorIntentions(code,snapshot,{signal}={}){rule(code?.kind==='behavior','Agent requires a behavior artifact');const intents=[];executeCode(code,'run',snapshot,{intent:action=>{rule(intents.length<4&&action&&typeof action.kind==='string','Too many or invalid agent intentions');intents.push(copy(action));}},{signal});return intents;}
export function runBehaviors(world,definition){
  if(world.tick%10)return;
  for(const [target,installed]of Object.entries(world.behaviors||{})){
    const agent=world.state.entities.find(e=>e.id===target);if(!agent)continue;
    try{rule(typeof definition.adapter.agentAct==='function','This game has no agent action contract');const intentions=behaviorIntentions(installed.code,behaviorSnapshot(world,agent));
      // Validate all intentions on a copy before committing any of them.
      const candidate=copy(world),subject=candidate.state.entities.find(e=>e.id===target);
      for(const action of intentions)definition.adapter.agentAct(candidate,subject,action);
      world.state=candidate.state;world.events=candidate.events;world.sequence=candidate.sequence;installed.failures=0;delete installed.error;
    }catch(error){installed.failures=(installed.failures||0)+1;installed.error=error.message.slice(0,200);if(installed.failures>=3){delete agent.behaviorId;delete world.behaviors[target];log(world,`${agent.name||agent.kind} returned to authored behavior.`);}}
  }
}
export function basicAgentAction(world,agent,action,{kinds=['resident'],move=true}={}){
  rule(kinds.includes(agent.kind),'Not a supported agent');
  if(action.kind==='idle')return;
  if(action.kind==='say'){rule(typeof action.text==='string'&&action.text.length<=300,'Invalid agent dialogue');agent.dialogue=action.text;return;}
  rule(move&&action.kind==='move'&&Number.isInteger(action.dx)&&Number.isInteger(action.dz)&&Math.abs(action.dx)+Math.abs(action.dz)===1,'Unsupported agent action');
  const x=agent.x+action.dx,z=agent.z+action.dz;rule(x>=0&&x<24&&z>=0&&z<18,'Agent boundary');
  rule(!world.state.entities.some(e=>e.region===agent.region&&e.solid&&e.x===x&&e.z===z)&&!(world.state.collision?.[agent.region]||[]).some(([a,b])=>a===x&&b===z),'Agent path blocked');agent.x=x;agent.z=z;agent.facing={dx:action.dx,dz:action.dz};
}
export const modulesHash=modules=>codeHash(modules);
