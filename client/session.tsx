import {engineSessionKey} from './connection';
import { useEffect, useRef, useState } from 'react';
import { actionId } from './integrity';
import {createClientRuntime} from '../src/client-runtime.js';
import {createRemoteSessionTransport} from './session-transport';

export interface GameConnection { worldId: string; playerId: string; token: string }
export function useGameSession(storageKey: string,{connectWorld=true,definition=null as any}={}) {
  const local=globalThis.INFINITE_LOCAL_TRANSPORT;
  const [mode,setMode]=useState<'local'|'remote'>(local?'local':'remote');
  globalThis.INFINITE_SESSION_MODE=mode;
  const remote=useRemoteGameSession(storageKey,{connectWorld:connectWorld&&mode==='remote',enabled:!local||mode==='remote',definition});
  const [session,setSession]=useState<GameConnection|null>(()=>{try{return JSON.parse(localStorage.getItem(storageKey+':local')||'null');}catch{return null;}});
  const [world,setWorld]=useState<any>(null),[info,setInfo]=useState<any>(null),[connected,setConnected]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const callbacks=useRef(new Map<string,(accepted:boolean)=>void>()),lastEvent=useRef(-1),noticeTimer=useRef<any>(null);
  useEffect(()=>{
    if(!local||mode!=='local')return;let stopped=false;
    void local.info().then(data=>{if(!stopped)setInfo(data);}).catch(e=>{if(!stopped)setError(e.message);});
    const unsubscribe=local.subscribe(message=>{
      if(stopped)return;
      if(message.type==='world'){setWorld(message.world);setConnected(true);const event=message.world.events.at(-1);if(event&&event.sequence!==lastEvent.current){lastEvent.current=event.sequence;setNotice(event.text);clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(''),2000);}}
      else if(message.type==='action-result'){callbacks.current.get(message.id)?.(!!message.accepted);callbacks.current.delete(message.id);}
      else if(message.type==='error')setError(message.message);
    });
    if(session&&connectWorld)void local.resume(session).then(()=>{if(!stopped)local.play();}).catch(e=>{if(!stopped)setError(e.message);});
    return()=>{stopped=true;unsubscribe();local.pause();clearTimeout(noticeTimer.current);for(const callback of callbacks.current.values())callback(false);callbacks.current.clear();};
  },[local,mode,session,connectWorld]);
  async function start(seed:string,name:string,worldId?:string){
    if(!local)return remote.start(seed,name,worldId);
    if(worldId){setMode('remote');return remote.start(seed,name,worldId);}
    setError('');try{const saved=await local.start(seed,name);localStorage.setItem(storageKey+':local',JSON.stringify(saved));setMode('local');setSession(saved);}catch(e:any){setError(e.message);}
  }
  function resumeLocal(){if(local){setMode('local');setConnected(false);}}
  if(!local||mode==='remote')return {...remote,start,resumeLocal,mode:'remote'};
  const act=(action:any,onResult?:(accepted:boolean)=>void)=>{if(!connected){onResult?.(false);return;}const id=actionId();if(onResult)callbacks.current.set(id,onResult);void local.act(id,action).catch(e=>{callbacks.current.get(id)?.(false);callbacks.current.delete(id);setError(e.message);});};
  const send=(message:any)=>{void local.send(message).catch(e=>setError(e.message));};
  function leave(){local.pause();setSession(null);setWorld(null);setConnected(false);localStorage.removeItem(storageKey+':local');}
  return {session,world,info,connected,error,setError,notice,send,act,start,leave,resumeLocal,mode:'local',diagnostics:undefined,player:world?.players[session?.playerId||'']};
}
function useRemoteGameSession(storageKey: string,{connectWorld=true,enabled=true,definition=null as any}={}) {
  const [session,setSession]=useState<GameConnection|null>(()=>{try{return JSON.parse(localStorage.getItem(engineSessionKey(storageKey))||'null');}catch{return null;}});
  const [world,setWorld]=useState<any>(null),[info,setInfo]=useState<any>(null),[connected,setConnected]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const transport=useRef<any>(null),localRuntime=useRef<any>(null),callbacks=useRef(new Map<string,(accepted:boolean)=>void>()),noticeTimer=useRef<any>(null),lastEvent=useRef(-1),connectedRef=useRef(false);
  connectedRef.current=connected;
  const finish=(id:string,accepted:boolean)=>{callbacks.current.get(id)?.(accepted);callbacks.current.delete(id);};
  useEffect(()=>{
    if(!enabled)return;
    const current=createRemoteSessionTransport(definition);transport.current=current;let stopped=false,firstSnapshot=true;
    if(definition)localRuntime.current=createClientRuntime(definition,{maxLeadTicks:definition.predictionLeadTicks??2});
    void current.info().then(data=>{if(stopped)return;setInfo(data);if(definition)localRuntime.current=createClientRuntime({...definition,logicModules:data.logicModules||[]},{maxLeadTicks:definition.predictionLeadTicks??2});}).catch(e=>{if(!stopped)setError(e.message);});
    const unsubscribe=current.subscribe(message=>{
      if(stopped)return;
      if(message.type==='world'){
        setWorld(localRuntime.current?.receive(message.world,message.acknowledged)||message.world);setConnected(true);
        for(const id of message.acknowledged||[])finish(id,true);
        if(firstSnapshot){firstSnapshot=false;for(const pending of localRuntime.current?.pendingActions||[])void current.send(pending).catch(e=>setError(e.message));}
        const event=message.world.events.at(-1);if(event&&event.sequence!==lastEvent.current){lastEvent.current=event.sequence;setNotice(event.text);clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(''),2000);}
      }else if(message.type==='action-result'){const next=localRuntime.current?.acknowledge(message.id,message.revision,message.accepted);if(next)setWorld(next);finish(message.id,!!message.accepted);}
      else if(message.type==='disconnected'){localRuntime.current?.clearTransientActions();firstSnapshot=true;setConnected(false);}
      else if(message.type==='error'){if(message.id){finish(message.id,false);const next=localRuntime.current?.acknowledge(message.id,0,false);if(next)setWorld(next);}setError(message.message);}
    });
    if(session&&connectWorld)void current.resume(session).catch(e=>setError(e.message));
    const timer=setInterval(()=>{if(!connectedRef.current)return;try{const next=localRuntime.current?.step(definition?.simulationStep||.1);if(next)setWorld(next);}catch(e:any){setError(e.message);}},(definition?.simulationStep||.1)*1000);
    return()=>{stopped=true;unsubscribe();clearInterval(timer);clearTimeout(noticeTimer.current);void current.close();for(const callback of callbacks.current.values())callback(false);callbacks.current.clear();};
  },[session,connectWorld,enabled]);
  const send=(message:any)=>{void transport.current?.send(message).catch(e=>setError(e.message));};
  const act=(action:any,onResult?:(accepted:boolean)=>void)=>{
    if(!connected){onResult?.(false);setError('Reconnecting to the world…');return;}
    const id=actionId();if(onResult)callbacks.current.set(id,onResult);
    try{const next=localRuntime.current?.predict(id,session?.playerId,action);if(next)setWorld(next);}catch(e:any){finish(id,false);setError(e.message);return;}
    void transport.current?.act(id,action).catch(e=>{finish(id,false);const next=localRuntime.current?.acknowledge(id,0,false);if(next)setWorld(next);setError(e.message);});
  };
  async function start(seed:string,name:string,worldId?:string){
    setError('');const current=createRemoteSessionTransport(definition);
    try{const data=await current.start(seed,name,worldId);localStorage.setItem(engineSessionKey(storageKey),JSON.stringify(data));setConnected(false);setSession(data);}catch(e:any){setError(e.message);}finally{await current.close();}
  }
  function leave(){localRuntime.current?.reset();setConnected(false);setSession(null);setWorld(null);localStorage.removeItem(engineSessionKey(storageKey));}
  return {session,world,info,connected,error,setError,notice,send,act,start,leave,diagnostics:localRuntime.current?.diagnostics,player:world?.players[session?.playerId||'']};
}

export interface PlaySceneProps { world: any; player: any; view: string; assets: any; paused: boolean; selected: string; cell: {x:number;z:number}; hovered?:{id?:string;x:number;z:number}|null; hover?:(target:{id?:string;x:number;z:number}|null)=>void; move: (dx:number,dz:number)=>void; interact:(id?:string)=>void; select:(id:string)=>void; aim:(cell:{x:number;z:number})=>void; attack:(id?:string)=>void; jump?:()=>void; preview?:any }
export function nearestObject(world: any, player: any, selected = '') {
  const candidates = world.state.entities.filter((e:any)=>e.region===player.region && !['wall','decoration','scenery'].includes(e.kind) && Math.hypot(e.x-player.x,e.z-player.z)<=2.05);
  return candidates.find((e:any)=>e.id===selected) || candidates.sort((a:any,b:any)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z))[0];
}

// Client-owned scenes use this technical input service, rather than a shared game UI.
export function heldInput(handlers: {move:(dx:number,dz:number)=>void;interact:()=>void;attack?:()=>void;paused:()=>boolean;jump?:()=>void;side?:boolean}) {
  const held=new Map<string,number>();let last=0,lastInteraction=0,direction=0,order=0;
  function axis(){const keys=[...held.entries()].filter(([k])=>['a','d','arrowleft','arrowright'].includes(k)).sort((a,b)=>b[1]-a[1]);return keys.length?(['a','arrowleft'].includes(keys[0][0])?-1:1):0;}
  function emit(now:number,force=false){if(!handlers.side)return;const next=handlers.paused()?0:axis();if(next!==direction||force&&next!==0){direction=next;last=now;handlers.move(next,0);}}
  const physicalKey=(e:KeyboardEvent)=>({KeyA:'a',KeyD:'d',KeyW:'w',KeyS:'s',KeyE:'e',Space:' ',ArrowLeft:'arrowleft',ArrowRight:'arrowright',ArrowUp:'arrowup',ArrowDown:'arrowdown'} as Record<string,string>)[e.code]||e.key.toLowerCase();
  const down=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.matches?.('input,textarea,select')||e.ctrlKey||e.metaKey)return;const key=physicalKey(e);if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','e'].includes(key))e.preventDefault();if(e.repeat)return;if(handlers.paused())return;held.set(key,++order);emit(performance.now());if(key==='e'){lastInteraction=performance.now();handlers.interact();}if(key===' ')handlers.jump?handlers.jump():handlers.attack?.();};
  const up=(e:KeyboardEvent)=>{held.delete(physicalKey(e));emit(performance.now());},blur=()=>{held.clear();emit(performance.now());};
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
  // Held input refresh must not depend on Phaser's render/update cadence.
  const heartbeat=setInterval(()=>{if(handlers.paused()){held.clear();emit(performance.now());}else emit(performance.now(),true);},100);
  return {tick(now:number){if(handlers.paused()){held.clear();emit(now);return;}if(held.has('e')&&now-lastInteraction>450){lastInteraction=now;handlers.interact();}if(handlers.side){emit(now);return;}if(now-last<220)return;const dirs:Record<string,number[]>={w:[0,-1],arrowup:[0,-1],s:[0,1],arrowdown:[0,1],a:[-1,0],arrowleft:[-1,0],d:[1,0],arrowright:[1,0]};const entry=[...held.entries()].filter(([key])=>dirs[key]).sort((a,b)=>b[1]-a[1])[0];if(entry){last=now;const [x,z]=dirs[entry[0]];handlers.move(x,z);}},dispose(){clearInterval(heartbeat);blur();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);}};
}

export {RenderMotion} from './motion.js';
