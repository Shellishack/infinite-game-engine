import {mkdtemp,rm} from 'node:fs/promises';
import {dirname,join,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {copy,requireRule as rule} from './core.js';

export async function verifyProjectScenario({projectDir,definition,publicDir,world,target,resourceDir,signal}) {
  const runner=definition.verificationProfile.runner;
  rule(typeof runner==='string' && /^game\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:ts|mjs|js)$/.test(runner),'Invalid project verification entry point');
  const base=resolve(projectDir),file=resolve(base,runner);
  rule(file.startsWith(join(base,'game')+sep),'Verification entry point must stay in game/');
  const [{chromium},{createCoopServer},scenario]=await Promise.all([
    import('@playwright/test'),import('./co-op-server.js'),import(pathToFileURL(file).href),
  ]);
  rule(typeof scenario.verify==='function','Project scenario must export verify');
  const root=await mkdtemp(join(tmpdir(),'ig-project-e2e-'));
  let service,browser;
  try {
    signal?.throwIfAborted();
    service=createCoopServer({definition:{...definition,verificationProfile:null},root:join(root,'world'),publicDir,resourceDir,libraryRoot:join(root,'library'),communityUrl:'',host:'127.0.0.1',port:0,harness:{capabilities:[]},verifyPublications:false});
    const address=await service.start(),created=service.runtime.create('Engine browser verification world'),host=service.runtime.join(created.id,'Verifier');
    if(world) service.runtime.mutate(created.id,w=>{
      w.state=copy(world.state);w.packs=copy(world.packs);w.chunks=copy(world.chunks);
      w.ruleModules=copy(world.ruleModules||definition.logicModules||[]);w.rulesVersion=world.rulesVersion;
    });
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
    const checks=await scenario.verify({
      browser,url:`http://127.0.0.1:${address.port}`,target,signal,
      session:{worldId:created.id,playerId:host.id,token:host.token},
      savedWorld:()=>service.runtime.store.load(created.id),
    });
    rule(Array.isArray(checks)&&checks.length>0&&checks.every(check=>typeof check==='string'&&check.length>0),'Project browser scenario produced no acceptance checks');
    signal?.throwIfAborted();
    return {format:'infinite-games-e2e',version:1,passed:true,suite:'project',checks,completedAt:new Date().toISOString()};
  } finally {
    try { await browser?.close(); } finally {
      try { await service?.close(); } finally {
        if(dirname(resolve(root))===resolve(tmpdir())) await rm(root,{recursive:true,force:true});
      }
    }
  }
}
