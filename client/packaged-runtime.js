import {createLocalSessionTransport} from '../src/local-session.js';
import {readContentEnvelope} from '../src/local-generation.js';

export async function configurePackagedRuntime({definition,engineEndpoint=''}) {
  const generation=async request=>{
    const endpoint=localStorage.getItem('infinite-games:server') || engineEndpoint;
    if(!endpoint)throw new Error('Connect an engine server to generate more content');
    const url=new URL(endpoint);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('Generation server must use HTTPS');
    const key=sessionStorage.getItem('infinite-games:key:'+endpoint.replace(/\/$/,'')) || '';
    const response=await fetch(endpoint.replace(/\/$/,'')+'/api/local-generation',{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(request),signal:AbortSignal.timeout(180000)});
    const data=await readContentEnvelope(response);if(!response.ok)throw new Error(data.error||'Generation failed');return data;
  };
  // A global rendezvous works even when the wrapper and game use distinct module bundles.
  globalThis.INFINITE_LOCAL_TRANSPORT=await createLocalSessionTransport({definition,generation});
}
