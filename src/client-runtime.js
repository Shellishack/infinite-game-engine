import {copy,applyGameAction,applyGameTick,requireRule} from './core.js';

// The same complete reducers and fixed-step simulation run locally and on host.
// Reconciliation always starts from authority; predicted resource changes cannot
// become committed inventory without an action receipt from the host.
export function createClientRuntime(definition,{maxLeadTicks=2}={}) {
  let authority=null,current=null,pending=[],lead=0,lastError='',executions=0;
  const online=w=>new Set(Object.values(w.players).filter(p=>p.online!==false).map(p=>p.id));
  function rebuild(){if(!authority)return;const desired=current?.id===authority.id?current.tick:authority.tick;current=copy(authority);lead=0;const advance=target=>{while(current.tick<target&&lead<maxLeadTicks){applyGameTick(current,definition,definition.simulationStep||.1,online(current));lead++;}};
    for(const item of pending){try{if(!definition.adapter.transientActions?.includes(item.action.kind))advance(item.tick??authority.tick);const next=copy(current);applyGameAction(next,definition,item.playerId,item.action,online(next));current=next;executions++;}catch(error){lastError=error.message;}}advance(desired);
  }
  return {
    receive(snapshot,acknowledged=[]){requireRule(snapshot.game===definition.id,'Wrong client game package');if(authority&&snapshot.id===authority.id&&snapshot.revision<authority.revision)return current;
      if(authority&&snapshot.id!==authority.id)pending=[];
      authority=copy(snapshot);pending=pending.filter(p=>!acknowledged.includes(p.id)&&(p.ackRevision===undefined||p.ackRevision>snapshot.revision));rebuild();return copy(current);},
    predict(id,playerId,action){requireRule(authority,'Client needs a snapshot');requireRule(pending.length<64,'Too many pending actions');const transient=definition.adapter.transientActions?.includes(action.kind);if(transient)pending=pending.filter(p=>p.playerId!==playerId||p.action.kind!==action.kind);if(!pending.some(p=>p.id===id))pending.push({id,playerId,action:copy(action),tick:current.tick});if(transient){const next=copy(current);applyGameAction(next,definition,playerId,action,online(next));current=next;}else rebuild();return copy(current);},
    acknowledge(id,revision,accepted=true){const item=pending.find(p=>p.id===id);if(!item)return;if(!accepted)pending=pending.filter(p=>p.id!==id);else item.ackRevision=revision;pending=pending.filter(p=>p.ackRevision===undefined||p.ackRevision>authority.revision);rebuild();return current&&copy(current);},
    step(seconds=definition.simulationStep||.1){if(!current||lead>=maxLeadTicks)return current&&copy(current);applyGameTick(current,definition,seconds,online(current));lead++;executions++;return copy(current);},
    // Standalone/offline execution uses the full rules without authority packets.
    localAction(playerId,action){requireRule(current,'Client needs an initial world');const next=copy(current);applyGameAction(next,definition,playerId,action,online(next));next.revision++;current=next;authority=copy(next);executions++;return copy(current);},
    localStep(seconds=definition.simulationStep||.1){requireRule(current,'Client needs an initial world');applyGameTick(current,definition,seconds,online(current));current.revision++;authority=copy(current);executions++;return copy(current);},
    get world(){return current&&copy(current);},get diagnostics(){return {pending:pending.length,leadTicks:lead,executions,lastError,rulesVersion:current?.rulesVersion};},
    get pendingActions(){return pending.map(p=>({type:'action',id:p.id,action:copy(p.action)}));},
    clearTransientActions(){pending=pending.filter(p=>!definition.adapter.transientActions?.includes(p.action.kind));rebuild();},
    reset(){authority=current=null;pending=[];lead=0;},
  };
}
