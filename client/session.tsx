import {engineFetch,engineSocketUrl,engineAccessKey,engineSessionKey} from './connection';
import { useEffect, useRef, useState } from 'react';
import { actionId } from './integrity';
import {createClientRuntime} from '../src/client-runtime.js';

export interface GameConnection { worldId: string; playerId: string; token: string }
export function useGameSession(storageKey: string,{connectWorld=true,definition=null as any}={}) {
  const [session, setSession] = useState<GameConnection | null>(() => { try { return JSON.parse(localStorage.getItem(engineSessionKey(storageKey)) || 'null'); } catch { return null; } });
  const [world, setWorld] = useState<any>(null), [info, setInfo] = useState<any>(null), [connected, setConnected] = useState(false), [error, setError] = useState(''),[notice,setNotice]=useState('');
  const lastEvent=useRef(-1),noticeTimer=useRef<any>(null);
  const socket = useRef<WebSocket | null>(null);const actionCallbacks=useRef(new Map<string,(accepted:boolean)=>void>());const finishAction=(id:string,accepted:boolean)=>{const callback=actionCallbacks.current.get(id);actionCallbacks.current.delete(id);callback?.(accepted);};
  const localRuntime=useRef<any>(null);if(!localRuntime.current&&definition)localRuntime.current=createClientRuntime(definition,{maxLeadTicks:definition.predictionLeadTicks??2});
  useEffect(() => { engineFetch('/api/info').then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Engine unavailable');return data;}).then(data=>{if(definition)localRuntime.current=createClientRuntime({...definition,logicModules:data.logicModules||[]},{maxLeadTicks:definition.predictionLeadTicks??2});setInfo(data);}).catch(() => setError('The world server is unavailable.')); }, []);
  useEffect(()=>{if(!connectWorld||!definition)return;const timer=setInterval(()=>{if(socket.current?.readyState!==1)return;try{const next=localRuntime.current?.step(definition.simulationStep||.1);if(next)setWorld(next);}catch(e:any){setError(e.message);}},(definition.simulationStep||.1)*1000);return()=>clearInterval(timer);},[connectWorld]);
  useEffect(() => {
    if (!session||!connectWorld) return; let stopped = false, timer: any;
    const connect = () => {
      if (stopped) return; const ws = new WebSocket(engineSocketUrl()); socket.current = ws;
      ws.onopen = () => ws.send(JSON.stringify({type:'hello', ...session,serverAccessKey:engineAccessKey(),clientRuleProtocol:definition?.clientRuleProtocol||1}));
      let firstSnapshot=true;
      ws.onmessage = event => { const message = JSON.parse(event.data); if (message.type === 'world') { setWorld(localRuntime.current?.receive(message.world,message.acknowledged)||message.world); setConnected(true);for(const acknowledged of message.acknowledged||[])finishAction(acknowledged,true);if(firstSnapshot){firstSnapshot=false;for(const pending of localRuntime.current?.pendingActions||[])ws.send(JSON.stringify(pending));}const e=message.world.events.at(-1);if(e&&e.sequence!==lastEvent.current){lastEvent.current=e.sequence;setNotice(e.text);clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(''),2000);} } else if(message.type==='action-result'){const next=localRuntime.current?.acknowledge(message.id,message.revision,message.accepted);if(next)setWorld(next);finishAction(message.id,!!message.accepted);}else if (message.type === 'error') {if(message.id){finishAction(message.id,false);const next=localRuntime.current?.acknowledge(message.id,0,false);if(next)setWorld(next);}setError(message.message);} };
      ws.onclose = () => { localRuntime.current?.clearTransientActions();setConnected(false); if (!stopped) timer = setTimeout(connect, 1200); };
    }; connect();
    return () => { stopped = true; clearTimeout(timer);clearTimeout(noticeTimer.current); socket.current?.close();actionCallbacks.current.clear(); };
  }, [session,connectWorld]);
  const send = (message: any) => { if (socket.current?.readyState === 1) socket.current.send(JSON.stringify(message)); else setError('Reconnecting to the world…'); };
  const act = (action: any,onResult?:(accepted:boolean)=>void) => {if(socket.current?.readyState!==1){setError('Reconnecting to the world…');onResult?.(false);return;}const id=actionId();if(onResult)actionCallbacks.current.set(id,onResult);try{const next=localRuntime.current?.predict(id,session?.playerId,action);if(next)setWorld(next);}catch(e:any){setError(e.message);}send({type:'action',id,action});};
  async function start(seed: string, name: string, worldId?: string) {
    setError('');
    try {
      const response = await engineFetch(worldId ? '/api/join' : '/api/worlds', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(worldId ? {worldId,name} : {seed,name})});
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      localStorage.setItem(engineSessionKey(storageKey),JSON.stringify(data)); setSession(data);
    } catch (e: any) { setError(e.message); }
  }
  function leave() { localRuntime.current?.reset();setSession(null); setWorld(null); localStorage.removeItem(engineSessionKey(storageKey)); }
  return {session,world,info,connected,error,setError,notice,send,act,start,leave,diagnostics:localRuntime.current?.diagnostics,player:world?.players[session?.playerId || '']};
}

export interface PlaySceneProps { world: any; player: any; view: string; assets: any; paused: boolean; selected: string; cell: {x:number;z:number}; move: (dx:number,dz:number)=>void; interact:(id?:string)=>void; select:(id:string)=>void; aim:(cell:{x:number;z:number})=>void; attack:(id?:string)=>void; jump?:()=>void; preview?:any }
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
  return {tick(now:number){if(handlers.paused()){held.clear();emit(now);return;}if(held.has('e')&&now-lastInteraction>450){lastInteraction=now;handlers.interact();}if(handlers.side){emit(now,now-last>=100);return;}if(now-last<220)return;const dirs:Record<string,number[]>={w:[0,-1],arrowup:[0,-1],s:[0,1],arrowdown:[0,1],a:[-1,0],arrowleft:[-1,0],d:[1,0],arrowright:[1,0]};const entry=[...held.entries()].filter(([key])=>dirs[key]).sort((a,b)=>b[1]-a[1])[0];if(entry){last=now;const [x,z]=dirs[entry[0]];handlers.move(x,z);}},dispose(){blur();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);}};
}

export {RenderMotion} from './motion.js';
