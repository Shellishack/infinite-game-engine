import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { createSqliteStore } from '../src/sqlite-store.js';
import { createWorldRuntime } from '../src/core.js';
import { createJobManager, validateMedia } from '../src/jobs.js';
const definition = { id: 'test', rulesVersion: 1, skill: 'bounded', adapter: { initial: () => ({ regions: [{ id: 'home' }], entities: [] }), generationContext: () => ({}), validate(c) { if (!c.valid) throw new Error('Invalid proposal'); }, publish(w, c) { w.state.regions.push({ id: c.id }); } } };
const image = () => ({ role: 'image', views: ['2d'], base64: PNG.sync.write(new PNG({ width: 2, height: 2 })).toString('base64') });
async function waitFor(store, id, predicate) { for (let i = 0; i < 200; i++) { const w = store.load(id); if (predicate(w)) return w; await new Promise(resolve => setTimeout(resolve, 5)); } throw new Error('Job did not settle'); }
test('a failed engine end-to-end check prevents generated content publication',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-e2e-reject-')),store=createSqliteStore(root),runtime=createWorldRuntime({definition,store});let manager;try{const w=runtime.create('A rejected content proposal'),p=runtime.join(w.id,'Host');runtime.act(w.id,p.token,'settings',{kind:'settings',style:'original',enabled:true});manager=createJobManager({runtime,root,harness:{capabilities:['content'],generate:async()=>({id:'rejected',name:'Rejected',valid:true})},verifyCandidate:async()=>({passed:false})});const job=manager.submit(w.id,p.token,'content','rejected');const result=await waitFor(store,w.id,w=>w.jobs[job.id].status==='failed');assert.match(result.jobs[job.id].error,/End-to-end/);assert.equal(result.state.regions.length,1);assert.equal(result.chunks.rejected,undefined);}finally{await manager?.close();store.close();await rm(root,{recursive:true,force:true});}
});
test('chunk pinning, previews, rollback and media validation preserve gameplay', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-jobs-')), store = createSqliteStore(root), runtime = createWorldRuntime({ definition, store });
  const w = runtime.create('A test media frontier'), p = runtime.join(w.id, 'Host'); let manager;
  try {
    manager = createJobManager({ runtime, root, harness: { capabilities: ['image'], async generate() { return { palette: ['#112233', '#223344', '#334455', '#445566'], license: 'original', resources: [image()] }; } } });
    runtime.act(w.id, p.token, 'settings', { kind: 'settings', style: 'watercolor', enabled: true }); assert.equal(store.load(w.id).chunks.home.packId, 'authored-original');
    const job = manager.submit(w.id, p.token, 'assets', 'home'); assert.equal(manager.submit(w.id, p.token, 'assets', 'home').id, job.id);
    await waitFor(store, w.id, w => w.jobs[job.id].status === 'preview'); assert.equal(store.load(w.id).chunks.home.packId, 'authored-original');
    const before = store.load(w.id).state; manager.command(w.id, p.token, { kind: 'accept', chunk: 'home' }); assert.deepEqual(store.load(w.id).state, before); assert.equal(store.load(w.id).chunks.home.packId, job.id);
    manager.command(w.id, p.token, { kind: 'rollback', chunk: 'home' }); assert.equal(store.load(w.id).chunks.home.packId, 'authored-original');
    await assert.rejects(validateMedia({ ...image(), base64: 'bad' }), /PNG/);
    await assert.rejects(validateMedia({ role: 'model', base64: Buffer.from('not a glb').toString('base64') }), /GLB/);
    await assert.rejects(validateMedia({ role: 'music', base64: Buffer.from('not wav').toString('base64') }), /WAV/);
  } finally { await manager?.close(); store.close(); await rm(root, { recursive: true, force: true }); }
});
test('late content is rejected and cancelled media never publishes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-late-')), store = createSqliteStore(root), runtime = createWorldRuntime({ definition, store });
  const w = runtime.create('A test stale frontier'), p = runtime.join(w.id, 'Host'); let resolveResult;
  const manager = createJobManager({ runtime, root, harness: { capabilities: ['content'], generate: () => new Promise(resolve => { resolveResult = resolve; }) } });
  try {
    runtime.act(w.id, p.token, 'settings', { kind: 'settings', style: 'original', enabled: true });
    const job = manager.submit(w.id, p.token, 'content', 'next'); runtime.mutate(w.id, w => { w.state.regions.push({ id: 'changed' }); }); resolveResult({ id: 'next', valid: true });
    await waitFor(store, w.id, w => w.jobs[job.id].status === 'failed'); assert.equal(store.load(w.id).state.regions.some(r => r.id === 'next'), false);
    const cancelled = manager.submit(w.id, p.token, 'content', 'cancelled'); manager.command(w.id, p.token, { kind: 'cancel', job: cancelled.id }); resolveResult({ id: 'cancelled', valid: true });
    await new Promise(resolve => setTimeout(resolve, 20)); assert.equal(store.load(w.id).jobs[cancelled.id].status, 'cancelled'); assert.equal(store.load(w.id).state.regions.some(r => r.id === 'cancelled'), false);
  } finally { await manager.close(); store.close(); await rm(root, { recursive: true, force: true }); }
});
