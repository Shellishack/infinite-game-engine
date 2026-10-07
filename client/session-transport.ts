import {engineFetch,engineSocketUrl,engineAccessKey} from './connection';
export interface SessionTransport {
  mode: 'local' | 'remote';
  info(): Promise<any>;
  start(seed:string,name:string,worldId?:string):Promise<any>;
  resume(session:any):Promise<void>;
  subscribe(listener:(message:any)=>void):()=>void;
  act(id:string,action:any):Promise<any>;
  send(message:any):Promise<any>;
  resource(path:string):Promise<Response>;
  play():void;
  pause():void;
  close():Promise<void>;
}
declare global {var INFINITE_LOCAL_TRANSPORT: SessionTransport | undefined;var INFINITE_SESSION_MODE: 'local'|'remote'|undefined;}
export function createRemoteSessionTransport(definition:any):SessionTransport {
  const listeners=new Set<(message:any)=>void>();let socket:WebSocket|null=null,saved:any=null,timer:any,closed=false;
  const emit=(message:any)=>{for(const listener of listeners)listener(message);};
  async function request(path:string,input?:any) {const response=await engineFetch(path,input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{});const data=await response.json();if(!response.ok)throw new Error(data.error);return data;}
  function connect(){if(closed||!saved)return;socket=new WebSocket(engineSocketUrl());
    socket.onopen=()=>socket!.send(JSON.stringify({type:'hello',...saved,serverAccessKey:engineAccessKey(),clientRuleProtocol:definition?.clientRuleProtocol||1}));
    socket.onmessage=event=>{try{emit(JSON.parse(event.data));}catch(error:any){emit({type:'error',message:error.message});}};
    socket.onclose=()=>{emit({type:'disconnected'});if(!closed)timer=setTimeout(connect,1200);};
  }
  return {mode:'remote',info:()=>request('/api/info'),start:(seed,name,worldId)=>request(worldId?'/api/join':'/api/worlds',worldId?{worldId,name}:{seed,name}),
    async resume(session){saved=session;connect();},subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
    async act(id,action){if(socket?.readyState!==1)throw new Error('Reconnecting to the world…');socket.send(JSON.stringify({type:'action',id,action}));},
    async send(message){if(socket?.readyState!==1)throw new Error('Reconnecting to the world…');socket.send(JSON.stringify(message));},
    resource:engineFetch,play(){},pause(){},async close(){closed=true;clearTimeout(timer);socket?.close();listeners.clear();},
  };
}
