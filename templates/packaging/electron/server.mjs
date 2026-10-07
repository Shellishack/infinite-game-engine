import {startPackagedServer} from '@infinite-games/engine/packaged-server';
let service;
async function main(){
try {
  const started = await startPackagedServer({projectDir:process.env.INFINITE_PACKAGED_ROOT,dataDir:process.env.INFINITE_PACKAGED_DATA,accessKey:process.env.INFINITE_PACKAGED_KEY});
  service = started.service;
  process.parentPort.postMessage({url:`http://127.0.0.1:${started.address.port}`});
} catch(error) {process.parentPort.postMessage({error:error.message});process.exitCode=1;}
process.parentPort.on('message',async event=>{if(event.data?.type==='shutdown'){await service?.close();process.exit(0);}});
}
void main();
