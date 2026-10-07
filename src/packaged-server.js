import {readFileSync,existsSync} from 'node:fs';
import {resolve,sep,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createCoopServer} from './co-op-server.js';
import {createProcessHarness} from './jobs.js';
import {createRemoteContentHarness} from './local-generation.js';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

/** Starts only build-gated, integrity-checked payloads, independent of system Node. */
export async function startPackagedServer({projectDir,dataDir,accessKey}) {
  const root=resolve(projectDir), receipt=JSON.parse(readFileSync(join(root,'packaged-manifest.json'),'utf8'));
  if(receipt.version!==1||receipt.acceptance?.passed!==true)throw new Error('Packaged acceptance receipt missing');
  for(const [file,expected] of Object.entries(receipt.files)) {
    const path=resolve(root,file);if(!path.startsWith(root+sep)||sha256(readFileSync(path))!==expected)throw new Error('Packaged payload changed: '+file);
  }
  const loaded=await import(pathToFileURL(join(root,'rules.bundle.mjs')).href);
  const definition={...loaded.definition,...receipt.definition,projectDir:root};
  const harness=process.env.INFINITE_HARNESS_EXECUTABLE?createProcessHarness({executable:process.env.INFINITE_HARNESS_EXECUTABLE,args:JSON.parse(process.env.INFINITE_HARNESS_ARGS||'[]'),capabilities:(process.env.INFINITE_HARNESS_CAPABILITIES||'content').split(',')}):process.env.INFINITE_GENERATION_SERVER?createRemoteContentHarness({definition,endpoint:process.env.INFINITE_GENERATION_SERVER,accessKey:process.env.INFINITE_GENERATION_ACCESS_KEY}):createProcessHarness();
  const service=createCoopServer({definition,root:dataDir,publicDir:join(root,receipt.clientOutput),libraryRoot:join(dataDir,'community'),host:'127.0.0.1',port:0,accessKey,harness,allowedOrigins:[`http://${receipt.appId}.localhost`],clientConfig:{packaged:true}});
  const address=await service.start();return {service,address,definition};
}
