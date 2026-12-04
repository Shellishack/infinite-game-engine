import {copy,applyGameAction,applyGameTick,requireRule} from './core.js';
import {engineAttribution} from './engine-attribution.js';

// The same complete reducers and fixed-step simulation run locally and on host.
// Reconciliation always starts from authority; predicted resource changes cannot
// become committed inventory without an action receipt from the host.
export function createClientRuntime(definition,{maxLeadTicks=2}={}) {
  let authority=null,current=null,pending=[],inputHistory=[],inputOrder=0,lead=0,lastError='',executions=0;
  const online=w=>new Set(Object.values(w.players).filter(p=>p.online!==false).map(p=>p.id));
  function rebuild(){if(!authority)return;const desired=current?.id===authority.id?current.tick:authority.tick;current=copy(authority);lead=0;const advance=target=>{while(current.tick<target&&lead<maxLeadTicks){applyGameTick(current,definition,definition.simulationStep||.1,online(current));lead++;}};
    const replay=[...pending.filter(p=>!definition.adapter.transientActions?.includes(p.action.kind)),...inputHistory].sort((a,b)=>(a.tick??authority.tick)-(b.tick??authority.tick)||a.order-b.order);
    for(const item of replay){try{advance(item.tick??authority.tick);const next=copy(current);applyGameAction(next,definition,item.playerId,item.action,online(next));current=next;executions++;}catch(error){lastError=error.message;}}advance(desired);
  }
  return {
    engineAttribution,
    receive(snapshot,acknowledged=[]){requireRule(snapshot.game===definition.id,'Wrong client game package');if(definition.composition)requireRule(JSON.stringify(snapshot.composition)===JSON.stringify(definition.composition),'Client composition changed; reload the matching game package');if(authority&&snapshot.id===authority.id&&snapshot.revision<authority.revision)return current;
      if(authority&&snapshot.id!==authority.id){pending=[];inputHistory=[];}
      authority=copy(snapshot);const keep=p=>!acknowledged.includes(p.id)&&(p.ackRevision===undefined||p.ackRevision>snapshot.revision);pending=pending.filter(keep);inputHistory=inputHistory.filter(keep);rebuild();return copy(current);},
    predict(id,playerId,action){requireRule(authority,'Client needs a snapshot');if(pending.some(p=>p.id===id)||inputHistory.some(p=>p.id===id))return copy(current);requireRule(pending.length<64,'Too many pending actions');const transient=definition.adapter.transientActions?.includes(action.kind);if(transient)pending=pending.filter(p=>p.playerId!==playerId||p.action.kind!==action.kind);if(!pending.some(p=>p.id===id)){const item={id,playerId,action:copy(action),tick:current.tick,order:++inputOrder};pending.push(item);if(transient){inputHistory.push(item);if(inputHistory.length>128)inputHistory.shift();}}if(transient){const next=copy(current);applyGameAction(next,definition,playerId,action,online(next));current=next;}else rebuild();return copy(current);},
    acknowledge(id,revision,accepted=true){const item=pending.find(p=>p.id===id)||inputHistory.find(p=>p.id===id);if(!item)return;if(!accepted){pending=pending.filter(p=>p.id!==id);inputHistory=inputHistory.filter(p=>p.id!==id);}else{item.ackRevision=revision;if(revision>authority.revision)return current&&copy(current);}const keep=p=>p.ackRevision===undefined||p.ackRevision>authority.revision;pending=pending.filter(keep);inputHistory=inputHistory.filter(keep);rebuild();return current&&copy(current);},
    step(seconds=definition.simulationStep||.1){if(!current||lead>=maxLeadTicks)return current&&copy(current);applyGameTick(current,definition,seconds,online(current));lead++;executions++;return copy(current);},
    // Standalone/offline execution uses the full rules without authority packets.
    localAction(playerId,action){requireRule(current,'Client needs an initial world');const next=copy(current);applyGameAction(next,definition,playerId,action,online(next));next.revision++;current=next;authority=copy(next);executions++;return copy(current);},
    localStep(seconds=definition.simulationStep||.1){requireRule(current,'Client needs an initial world');applyGameTick(current,definition,seconds,online(current));current.revision++;authority=copy(current);executions++;return copy(current);},
    get world(){return current&&copy(current);},get diagnostics(){return {pending:pending.length,leadTicks:lead,executions,lastError,rulesVersion:current?.rulesVersion};},
    get pendingActions(){return pending.map(p=>({type:'action',id:p.id,action:copy(p.action)}));},
    clearTransientActions(){pending=pending.filter(p=>!definition.adapter.transientActions?.includes(p.action.kind));inputHistory=[];rebuild();},
    reset(){authority=current=null;pending=[];inputHistory=[];inputOrder=0;lead=0;},
  };
}
