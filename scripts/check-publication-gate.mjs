import { pathToFileURL } from 'node:url';
import { prototypeProject } from './prototype-project.mjs';
import {createCoopServer} from '../src/co-op-server.js';
import {loadGameProject} from '../src/project.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const project=prototypeProject('infinite-automation'),{definition}=await import(pathToFileURL(join(project,'game/definition.js')).href);loadGameProject(definition,{projectDir:project});
const root=await mkdtemp(join(tmpdir(),'ig-publication-gate-')),service=createCoopServer({definition,root:join(root,'world'),publicDir:join(project,'dist'),libraryRoot:join(root,'library'),communityUrl:'',port:0,host:'127.0.0.1',harness:{capabilities:['content'],async generate({context}){return {id:context.target,name:'Verified resource region',description:'An authored test fixture for verified publication.',deposits:['ore','coal','wood'].map((item,i)=>({item,x:6+i*3,z:9,remaining:1000}))};}}});
try{await service.start();const world=service.runtime.create('A publication verification fixture'),host=service.runtime.join(world.id,'Host');service.runtime.mutate(world.id,w=>w.settings.generationEnabled=true);const job=service.jobs.submit(world.id,host.token,'content','verified-region');const until=Date.now()+90000;let state;
 while(Date.now()<until){state=service.runtime.store.load(world.id);if(['complete','failed'].includes(state.jobs[job.id].status))break;assert.equal(state.chunks['verified-region'],undefined,'Candidate was published before browser verification');await new Promise(r=>setTimeout(r,50));}
 assert.equal(state.jobs[job.id].status,'complete',state.jobs[job.id].error);assert.equal(state.jobs[job.id].endToEnd.passed,true);assert.ok(state.chunks['verified-region']);console.log('Publication gate: generated region remained unpublished until its real browser end-to-end checks passed');
}finally{await service.close();await rm(root,{recursive:true,force:true});}
