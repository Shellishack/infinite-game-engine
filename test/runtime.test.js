import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGameEngine, createFileStore } from '../src/index.js';

test('seed, validation, serialized actions and saved continuation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'infinite-engine-'));
  try {
    const adapter = {
      id:'fixture', initial:()=>({count:0}), generationContext:run=>({seed:run.seed,count:run.state.count}),
      procedural:run=>({label:`Scene ${run.state.count}`}),
      validate:content=>{ assert.match(content.label,/^Scene \d+$/); },
      act:async(run,action)=>{ if(action.type!=='next')throw Error('Invalid action');run.state.count++;return {generate:true}; },
    };
    const config={adapter,store:createFileStore(dir),harness:{generationAvailable:false,decisionAvailable:false},skill:'fixture'};
    const engine=createGameEngine(config);
    const start=await engine.start({seed:'A world of luminous islands'});
    assert.equal(start.content.label,'Scene 0');assert.equal(start.contentSource,'procedural');
    await Promise.all([engine.act(start.id,{type:'next'}),engine.act(start.id,{type:'next'})]);
    const resumed=await createGameEngine(config).get(start.id);
    assert.equal(resumed.state.count,2);assert.equal(resumed.content.label,'Scene 2');assert.equal(resumed.seed,'A world of luminous islands');
    await assert.rejects(engine.act(start.id,{type:'bad'}),/Invalid action/);
    await assert.rejects(engine.start({seed:'tiny'}),/seed prompt/);
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('invalid model content falls back without publishing it', async () => {
  const dir=await mkdtemp(join(tmpdir(),'infinite-engine-'));
  try {
    const engine=createGameEngine({
      adapter:{id:'fixture',initial:()=>({}),generationContext:()=>({}),procedural:()=>({safe:true}),validate:c=>{if(c?.safe!==true)throw Error('Invalid candidate');},act:()=>({generate:false})},
      store:createFileStore(dir),harness:{generationAvailable:true,decisionAvailable:false,generate:async()=>({safe:false})},skill:'fixture',
    });
    const run=await engine.start({seed:'A safe world of islands'});
    assert.equal(run.content.safe,true);assert.equal(run.contentSource,'procedural');assert.match(run.contentIssue,/Invalid candidate/);
  } finally { await rm(dir,{recursive:true,force:true}); }
});
