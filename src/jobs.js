import { MEDIA_ROLES, validateMedia } from './media.js';
export { MEDIA_ROLES, validateMedia } from './media.js';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { copy, requireRule, starterPack, contentResourcePack, log, connectPreparedRegion } from './core.js';
import { createHarness } from './harness.js';
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');


export function createContentHarness(config = {}) {
  const legacy = createHarness(config);
  return { capabilities: legacy.generationAvailable ? ['content'] : [], generate: request => legacy.generate(request) };
}
// Provider-neutral host bridge. One process per request, one JSON input/output.
// No shell interpolation; executable and arguments come only from host configuration.
export function createProcessHarness({ executable, args = [], capabilities = ['content'] } = {}) {
  requireRule(capabilities.every(role => [...MEDIA_ROLES,'logic','behavior'].includes(role)), 'Unknown harness capability');
  return {
    capabilities: executable ? capabilities : [],
    async generate({ skill, context, signal }) {
      requireRule(executable, 'No harness connected');
      return new Promise((resolve, reject) => {
        const child = spawn(executable, args, { shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
        let output = '', settled = false;
        const finish = (error, value) => { if (settled) return; settled = true; clearTimeout(timeout); signal?.removeEventListener('abort', abort); error ? reject(error) : resolve(value); };
        const abort = () => { child.kill(); finish(new Error('Generation cancelled')); };
        const timeout = setTimeout(abort, 180000);
        signal?.addEventListener('abort', abort, { once: true });
        child.on('error', error => finish(error));
        child.stdout.on('data', data => { output += data.toString(); if (output.length > 32 * 1024 * 1024) { child.kill(); finish(new Error('Harness output exceeds limit')); } });
        child.stderr.resume();
        child.on('exit', code => { if (code !== 0) return finish(new Error(`Harness exited ${code}`)); try { finish(null, JSON.parse(output)); } catch { finish(new Error('Harness must return one JSON object')); } });
        child.stdin.on('error', error => finish(error));
        child.stdin.end(JSON.stringify({ version: 1, skill, context }));
        if (signal?.aborted) abort();
      });
    },
  };
}

export function createJobManager({ runtime, harness, root,community,resourceDir=join(root,'resources'),verifyCandidate }) {
  const active = new Map(); let closing = false;
  const { store, definition } = runtime;
  // Interrupted jobs remain visible; host can explicitly retry after restart.
  for (const row of store.list()) { const world = store.load(row.id); if (world.game !== definition.id) continue; for (const job of Object.values(world.jobs)) if (['running', 'queued'].includes(job.status)) { job.status = 'interrupted'; job.error = 'Host restarted'; } store.save(world); }
  function submit(id, token, kind, target) {
    let job;
    runtime.mutate(id, world => {
      requireRule(Object.values(world.players).some(p => p.token === token && p.host), 'Host only');
      const reusable=kind==='content'&&(definition.bootstrapCandidates?.[target]||world.settings.communityReuse&&community);
      requireRule(world.settings.generationEnabled||reusable, 'Enable live generation or community reuse first');
      requireRule(['content', 'assets'].includes(kind) && typeof target === 'string' && /^[a-z0-9-]{1,80}$/.test(target), 'Invalid generation target');
      requireRule(kind !== 'assets' || Object.hasOwn(world.chunks, target), 'Chunk not found');
      const duplicate = Object.values(world.jobs).find(j => j.kind === kind && j.target === target && ['queued', 'running', 'preview'].includes(j.status)); if (duplicate) { job = duplicate; return; }
      requireRule(Object.keys(world.jobs).length < world.settings.jobLimit, 'Session generation budget reached');
      if (kind === 'content') requireRule(reusable||harness.capabilities.includes('content'), 'Connected harness cannot generate content');
      else requireRule(harness.capabilities.some(c => MEDIA_ROLES.includes(c)&&c !== 'content'), 'Connected harness has no media capabilities');
      const context = { seed: world.seed, style: world.settings.generationStyle, roles: harness.capabilities, target, game: definition.id, gameplay:definition.gameplay, contentContract:definition.contentContract, bootstrapVersion:definition.bootstrap?.version,rulesVersion:world.rulesVersion, history: world.events.slice(-20), state: definition.adapter.generationContext(world, target), assetContract:kind==='assets'?{slots:{backdrop:{role:'image',layout:{columns:1,rows:1}},grass:{role:'image',layout:{columns:1,rows:1}},workbench:{role:'sprite',layout:{columns:1,rows:1},frames:1},...Object.fromEntries(Object.keys(definition.catalog?.machines||{}).map(id=>[id,{role:'model',origin:'feet at y=0',collision:'Use authored footprint; no generated physics'}])),actors:{role:'sprite',layout:{columns:4,rows:4},frames:16},terrain:{role:'image',layout:{columns:2,rows:2}},player:{role:'sprite',layout:{columns:3,rows:4},frames:12},crops:{role:'sprite',layout:{columns:4,rows:3},frames:12},survivor:{role:'model',origin:'feet at y=0',animation:'walk'},infected:{role:'model',origin:'feet at y=0',animation:'walk'}},references:definition.assets?.resources.map(r=>({slot:r.slot,hash:r.hash,layout:r.layout}))||[],collision:'Preserve runtime-authored collision. Never infer physics from pixels.'}:undefined };
      const dependencies = kind === 'assets' ? { pack: world.chunks[target].packId, rules:world.rulesVersion } : { content: hash(world.state.regions), rules:world.rulesVersion };
      job = { id: randomUUID(), kind, target, status: 'queued', context, dependencies, snapshot: hash(context), createdAt: Date.now() }; world.jobs[job.id] = job;
    });
    void pump(id); return job;
  }
  async function execute(id, jobId) {
    const key = `${id}:${jobId}`, controller = new AbortController(); active.set(key, controller);
    try {
      let job; runtime.mutate(id, world => { job = copy(world.jobs[jobId]); requireRule(job.status === 'queued', 'Job no longer queued'); world.jobs[jobId].status = 'running'; });
      let prepared=null;const currentWorld=store.load(id);
      if(job.kind==='content'&&definition.bootstrapCandidates?.[job.target])prepared={content:{...copy(definition.bootstrapCandidates[job.target]),id:job.target},source:'bootstrap'};
      else if(job.kind==='content'&&currentWorld.settings.communityReuse&&community)prepared=await community.resolveContent(currentWorld,job.target);
      requireRule(prepared||currentWorld.settings.generationEnabled,'No compatible cached chunk is available and live generation is disabled');
      const result = prepared?prepared.content:await harness.generate({ skill: `${definition.skill}\n${job.kind === 'assets' ? 'Return {palette:[four hex colors],resources:[{role,slot,layout?,base64,views,frames?,rig?}],license:"..."}. PNG for images/sprites, GLB for models/animation, PCM WAV for audio. No executable content.' : 'Return the game content schema.'}`, context: job.context, signal: controller.signal });
      let pack=prepared?.pack;
      if (job.kind === 'assets') {
        requireRule(Array.isArray(result.resources) && result.resources.length > 0 && result.resources.length <= 24 && typeof result.license === 'string' && result.license.length <= 200, 'Invalid asset pack');
        requireRule(Array.isArray(result.palette) && result.palette.length === 4 && result.palette.every(c => /^#[0-9a-f]{6}$/i.test(c)), 'Invalid palette');
        const resources = []; let total = 0;
        for (const resource of result.resources) {
          requireRule(harness.capabilities.includes(resource.role) && Array.isArray(resource.views) && resource.views.length > 0 && resource.views.every(v => ['2d', '2.5d', '3d'].includes(v)), 'Unsupported media capability or view');
          const parsed = await validateMedia(resource); total += parsed.bytes.length; requireRule(total <= 24 * 1024 * 1024, 'Pack too large');
          await mkdir(join(root, 'resources'), { recursive: true }); await writeFile(join(root, 'resources', `${parsed.hash}.${parsed.format}`), parsed.bytes);
          const slot=resource.slot||({image:'terrain',sprite:'actors',model:'survivor'}[resource.role]||resource.role);requireRule(['actors','terrain','player','crops','survivor','infected','animation','music','sound','backdrop','grass','workbench',...Object.keys(definition.catalog?.machines||{})].includes(slot),'Unknown asset slot');
          if(resource.role==='sprite'&&slot==='actors')requireRule(resource.frames===16&&resource.layout?.columns===4&&resource.layout?.rows===4,'Actor atlas must be 4 by 4');
          resources.push({ id: parsed.hash, slot, layout:resource.layout,crop:resource.crop, role: resource.role, format: parsed.format, hash: parsed.hash, bytes: parsed.bytes.length, views: resource.views, frames: resource.frames, rig: resource.rig, url: `/resources/${parsed.hash}.${parsed.format}` });
        }
        pack = { ...starterPack(job.context.style), id: jobId, revision: Date.now(), resources, palette: result.palette, provenance: { source: 'harness', license: result.license } };
      } else {definition.adapter.validate(result,store.load(id));if(!pack&&definition.adapter.contentResources)pack=contentResourcePack(definition,result,starterPack(job.context.style));}
      let verification;
      if(verifyCandidate){const candidate=copy(store.load(id));if(job.kind==='assets'){candidate.packs[pack.id]=pack;candidate.chunks[job.target].packId=pack.id;}else{definition.adapter.validate(result,candidate);definition.adapter.publish(candidate,result);const chosen=pack||candidate.packs[candidate.chunks[candidate.state.regions[0].id].packId];candidate.packs[chosen.id]=chosen;candidate.chunks[result.id]={id:result.id,packId:chosen.id,history:[]};}verification=await verifyCandidate({world:candidate,target:job.kind==='assets'?job.target:result.id,signal:controller.signal});}
      if(verifyCandidate)requireRule(verification?.passed===true,'End-to-end verification failed');
      runtime.mutate(id, world => {
        const current = world.jobs[jobId]; requireRule(!controller.signal.aborted && current.status === 'running', 'Cancelled before publication'); requireRule(world.rulesVersion===job.dependencies.rules,'Rules changed before content publication');
        if(verification)current.endToEnd=verification;
        if (job.kind === 'assets') {
          requireRule(world.chunks[job.target].packId === job.dependencies.pack, 'Asset chunk changed before publication'); world.chunks[job.target].preview = pack; current.status = 'preview'; current.output = { packId: pack.id };
        } else {
          requireRule(hash(world.state.regions) === job.dependencies.content, 'Content dependencies changed'); definition.adapter.validate(result, world); definition.adapter.publish(world, result);
          connectPreparedRegion(world, definition, result.id);
          const authored = pack||world.packs[world.chunks[world.state.regions[0].id]?.packId]||starterPack(job.context.style); world.packs[authored.id] ??= authored; world.chunks[result.id] = { id: result.id, packId: authored.id, history: [], content:copy(result),source:prepared?.source||'harness',packageId:prepared?.packageId }; current.source=prepared?.source||'harness';current.status = 'complete'; current.output = { region: result.id }; log(world, `New region prepared (${current.source}): ${result.name}`);
        }
      });
    } catch (error) { runtime.mutate(id, world => { const job = world.jobs[jobId]; if (job.status !== 'cancelled') { job.status = controller.signal.aborted ? 'cancelled' : 'failed'; job.error = error.message; } }); }
    finally { active.delete(key); if (!closing) void pump(id); }
  }
  async function pump(id) {
    if (closing) return;
    const world = store.load(id), count = [...active.keys()].filter(k => k.startsWith(`${id}:`)).length;
    for (const job of Object.values(world.jobs).filter(j => j.status === 'queued'&&(world.settings.generationEnabled||j.kind==='content'&&(definition.bootstrapCandidates?.[j.target]||world.settings.communityReuse&&community))).slice(0, Math.max(0, world.settings.concurrency - count))) if (!active.has(`${id}:${job.id}`)) void execute(id, job.id);
  }
  function prefetch(id) {
    const world = store.load(id);
    if (!world?.settings.prefetch || (!world.settings.generationEnabled&&!world.settings.communityReuse&&!Object.keys(definition.bootstrapCandidates||{}).length) || (!harness.capabilities.includes('content')&&!world.settings.communityReuse&&!Object.keys(definition.bootstrapCandidates||{}).length)) return;
    const host = Object.values(world.players).find(p => p.host);
    if (!host || !runtime.online.get(id)?.has(host.id) || Object.keys(world.jobs).length >= world.settings.jobLimit) return;
    const last = world.state.regions.at(-1);
    if (!Object.values(world.players).some(p => runtime.online.get(id)?.has(p.id) && p.region === last.id)) return;
    const target = `expedition-${world.state.regions.length}`;
    if (Object.values(world.jobs).some(j => j.target === target && j.kind === 'content')) return;
    submit(id, host.token, 'content', target);
  }
  function command(id, token, action) {
    runtime.mutate(id, world => {
      requireRule(Object.values(world.players).some(p => p.token === token && p.host), 'Host only');
      if (action.kind === 'cancel') { const job = world.jobs[action.job]; requireRule(job && ['queued', 'running', 'preview'].includes(job.status), 'Job cannot be cancelled'); job.status = 'cancelled'; active.get(`${id}:${job.id}`)?.abort(); if (world.chunks[job.target]?.preview?.id === job.id) delete world.chunks[job.target].preview; }
      else if (action.kind === 'retry') { const job = world.jobs[action.job]; requireRule(job && ['failed', 'interrupted', 'cancelled'].includes(job.status) && !active.has(`${id}:${job.id}`), 'Job cannot be retried yet'); requireRule(world.settings.generationEnabled, 'Generation disabled'); job.context = { ...job.context, state: definition.adapter.generationContext(world, job.target), history: world.events.slice(-20) }; job.snapshot = hash(job.context); job.dependencies = job.kind === 'assets' ? { pack: world.chunks[job.target].packId, rules:world.rulesVersion } : { content: hash(world.state.regions), rules:world.rulesVersion }; job.status = 'queued'; delete job.error; }
      else {
        const chunk = world.chunks[action.chunk]; requireRule(chunk, 'Unknown chunk');
        if (action.kind === 'accept') { requireRule(chunk.preview, 'No preview'); const pack = chunk.preview; world.packs[pack.id] = pack; chunk.history.push(chunk.packId); chunk.packId = pack.id; delete chunk.preview; world.jobs[pack.id].status = 'complete'; }
        else if (action.kind === 'rollback') { requireRule(chunk.history.length > 0, 'No previous pack'); chunk.packId = chunk.history.pop(); }
        else throw new Error('Invalid job command');
      }
    }); void pump(id);
  }
  return { submit, command, prefetch, wake: pump, capabilities: harness.capabilities, async resource(name) { requireRule(/^[a-f0-9]{64}\.(png|glb|wav)$/.test(name), 'Invalid resource'); return readFile(join(resourceDir, name)); }, async close() { closing = true; for (const controller of active.values()) controller.abort(); while (active.size) await new Promise(resolve => setTimeout(resolve, 10)); } };
}

