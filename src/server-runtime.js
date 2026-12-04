import {readFileSync,existsSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {homedir} from 'node:os';
import {createCoopServer} from './co-op-server.js';
import {bootstrapGameEngine} from './engine-bootstrap.js';

export async function startEngineServer({projectDir=process.cwd(),port,host='127.0.0.1',dataDir,publicDir,libraryRoot,allowedOrigins=[],accessKey='',trustProxy=false,harness:providedHarness,validateContent,validationWorld,verifyCandidate}={}){
 if(!['127.0.0.1','localhost','::1'].includes(host)&&accessKey.length<24)throw Error('Network hosting requires a server access key (24+ characters)');
 const root=resolve(projectDir),configPath=resolve(root,'engine.project.json'),config=existsSync(configPath)?JSON.parse(readFileSync(configPath,'utf8')):{};
 const entry=resolve(root,config.entrypoints?.rules||'game/definition.js');if(!entry.startsWith(root+sep))throw Error('Game rules entry must stay inside its project');
 const loaded=await import(pathToFileURL(entry).href);if(!loaded.definition?.adapter)throw Error('Game project must export definition');
 const data=resolve(dataDir||resolve(root,'.data'));
 const {definition,harness,chunks}=await bootstrapGameEngine({definition:loaded.definition,projectDir:root,dataDir:data,harness:providedHarness,validateContent,validationWorld,verifyCandidate});
 const workspaceLibrary=resolve(import.meta.dirname,'../.community');const defaultLibrary=existsSync(resolve(import.meta.dirname,'../.git'))?workspaceLibrary:resolve(homedir(),'.infinite-games/community');
 const service=createCoopServer({definition,root:data,publicDir:resolve(publicDir||resolve(root,'dist')),libraryRoot:libraryRoot||process.env.INFINITE_COMMUNITY_DIRECTORY||defaultLibrary,port:port??config.server?.port??8793,host,harness,allowedOrigins,accessKey,trustProxy});
 try{const address=await service.start();return {service,address,definition,chunks};}catch(error){await service.close();throw error;}
}

export class EngineServer {
  #running;
  #closing;

  constructor(options) {
    this.options = options;
  }

  start() {
    if (this.#closing) return this.#closing.then(() => this.start());
    this.#running ??= startEngineServer(this.options).catch(error => {
      this.#running = undefined;
      throw error;
    });
    return this.#running;
  }

  close() {
    if (!this.#running) return this.#closing ?? Promise.resolve();
    const running = this.#running;
    this.#running = undefined;
    this.#closing = running.then(({ service }) => service.close(), () => {}).finally(() => {
      this.#closing = undefined;
    });
    return this.#closing;
  }
}
