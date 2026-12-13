import {copy, createWorldRuntime, requireRule as rule} from './core.js';
import {createMemoryWorldStore, openLocalWorldStore} from './local-store.js';
import {contentRequest, publishLocalContent, LOCAL_CONTENT_FORMAT} from './local-generation.js';
import {codeHash} from './code-runtime.js';

/** Local authority, not prediction. All changes are acknowledged only after durable commit. */
export async function createLocalSessionTransport({definition, persistence, generation, simulate = true, fetchResource = globalThis.fetch, locks = globalThis.navigator?.locks}) {
  rule(definition?.adapter, 'Offline play requires a portable game definition');
  persistence ??= await openLocalWorldStore(definition.id);
  const store = createMemoryWorldStore(await persistence.list());
  const runtime = createWorldRuntime({definition, store});
  let queue = Promise.resolve(), session = null, timer = null, closing = false;
  const listeners = new Set();
  function notify(message) {for (const listener of listeners) listener(message);}
  function snapshot() {return session ? runtime.view(session.worldId) : null;}
  function serialize(work) {
    const run = async () => {
      rule(!closing, 'Local session closed');
      // Re-read under a cross-window lock before every transaction.
      store.replace(await persistence.list()); const previous = store.snapshot();
      try {const result = await work(); await persistence.commit(store.snapshot()); return result;}
      catch(error) {store.replace(previous); throw error;}
    };
    const next = queue.then(() => locks ? locks.request('infinite-world:'+definition.id, run) : run());
    queue = next.catch(() => {}); return next;
  }
  async function start(seed, name, worldId) {
    const result = await serialize(() => {
      rule(!worldId, 'Join multiplayer through a remote transport');
      const world = runtime.create(seed), player = runtime.join(world.id, name);
      return {worldId:world.id, playerId:player.id, token:player.token};
    });
    return result;
  }
  async function resume(saved) {
    await serialize(() => {
      const world = store.load(saved.worldId); rule(world?.version === 1, 'Unsupported or missing local save');
      rule(world.rulesVersion === definition.rulesVersion || definition.adapter.upgrade, 'Save rules changed; migration required');
      const player = runtime.join(saved.worldId, '', saved.token); rule(player.id === saved.playerId, 'Invalid local session');
    });
    session = copy(saved); runtime.online.clear();runtime.online.set(session.worldId, new Set([session.playerId]));
    notify({type:'world', world:snapshot(), acknowledged:[]});
    void retryGeneration().catch(error => notify({type:'error',message:error.message}));
  }
  async function act(id, action) {
    rule(session, 'No local world');
    const result = await serialize(() => runtime.act(session.worldId, session.token, id, action));
    notify({type:'action-result', id, accepted:true, revision:result.revision});
    notify({type:'world', world:snapshot(), acknowledged:[id]});
    if(action.kind==='settings')void retryGeneration().catch(error=>notify({type:'error',message:error.message}));
    prefetch();return result;
  }
  async function requestGeneration(target) {
    rule(session, 'No local world');
    await serialize(() => runtime.mutate(session.worldId, world => {
      rule(!world.chunks[target], 'Chunk already available');
      const request = contentRequest(definition, world, target);
      const pending = Object.values(world.jobs).find(job => job.target === target && job.kind === 'content' && job.status !== 'complete');
      if (!pending) {
        rule(Object.keys(world.jobs).length < world.settings.jobLimit, 'Session generation budget reached');
        const id = globalThis.crypto.randomUUID(); world.jobs[id] = {id, kind:'content', target, status:'queued', request};
      }
    }));
    notify({type:'world', world:snapshot(), acknowledged:[]}); return retryGeneration();
  }
  let generating = null;
  function retryGeneration() {
    if (generating) return generating;
    generating = (async () => {
      if (!session) return;
      const worldId=session.worldId;
      for (const job of Object.values(store.load(worldId).jobs)) {
        if (!job.request || job.status === 'complete') continue;
        try {
          const bootstrap = definition.bootstrapCandidates?.[job.target];
          const request=await serialize(()=>runtime.mutate(worldId,world=>{rule(bootstrap||world.settings.generationEnabled,'Enable live generation to request new content');const refreshed=contentRequest(definition,world,job.target);world.jobs[job.id].request=refreshed;return refreshed;}));
          const envelope = bootstrap ? {format:LOCAL_CONTENT_FORMAT, version:1, game:definition.id, rulesVersion:definition.rulesVersion,
            contentContract:request.contentContract, target:job.target, content:copy(bootstrap), hash:codeHash(bootstrap),verification:definition.bootstrapCandidateVerification?.[job.target]} : await generation?.(copy(request));
          rule(envelope, 'Connect an engine server to generate more content');
          if(definition.verificationProfile)rule(envelope.verification?.passed===true&&envelope.verification.suite===definition.verificationProfile.suite&&(!bootstrap||envelope.verification.hash===envelope.hash),'Content candidate acceptance is required');
          await serialize(() => runtime.mutate(worldId, world => {
            const current = world.jobs[job.id]; if(current.status === 'complete') return;
            publishLocalContent(definition, world, envelope); current.status = 'complete'; delete current.error;
          }));
        } catch (error) {
          if(closing) return;
          await serialize(() => runtime.mutate(worldId, world => {world.jobs[job.id].status = 'pending'; world.jobs[job.id].error = error.message;}));
        }
        notify({type:'world', world:snapshot(), acknowledged:[]});
      }
    })().finally(() => {generating = null;}); return generating;
  }
  let prefetching=false;
  function prefetch() {
    if(prefetching||!session||closing)return;const world=store.load(session.worldId),last=world.state.regions.at(-1),target=`expedition-${world.state.regions.length}`;
    if(!world.settings.prefetch||(!world.settings.generationEnabled&&!definition.bootstrapCandidates?.[target])||world.players[session.playerId].region!==last.id||world.chunks[target]||Object.values(world.jobs).some(job=>job.kind==='content'&&job.target===target)||Object.keys(world.jobs).length>=world.settings.jobLimit)return;
    prefetching=true;void requestGeneration(target).catch(error=>notify({type:'error',message:error.message})).finally(()=>{prefetching=false;});
  }
  const online = () => {void retryGeneration().catch(error => notify({type:'error', message:error.message}));};
  const pause = () => {clearInterval(timer); timer = null;};
  let ticking=false;
  const play = () => {if (!simulate || timer || closing || !session) return;const step=definition.simulationStep||.1;let previous=performance.now();timer = setInterval(() => {
    if(ticking||closing)return;ticking=true;const now=performance.now(),elapsed=(now-previous)/1000,due=Math.max(1,Math.floor(elapsed/step)),count=Math.min(5,due);previous=now-Math.max(0,elapsed-due*step)*1000;
    void serialize(() => runtime.tick(session.worldId,step,count)).then(() => {notify({type:'world', world:snapshot(), acknowledged:[]});prefetch();}).catch(error => {pause(); notify({type:'error', message:error.message});}).finally(()=>{ticking=false;});
  }, step*1000);};
  const visibility = () => {if(globalThis.document?.hidden) pause(); else play();};
  globalThis.addEventListener?.('online', online); globalThis.document?.addEventListener('visibilitychange', visibility);
  return {
    mode:/** @type {const} */ ('local'), start, resume, act, retryGeneration,
    info: async () => ({id:definition.id, name:definition.name, defaultView:definition.defaultView,supportedViews:definition.supportedViews,composition:definition.composition,catalog:definition.catalog, assets:definition.assets, logicModules:definition.logicModules || [], capabilities:generation?['content']:[],local:true,contentContract:definition.contentContract,gameplayHash:definition.gameplay?.hash,agentKinds:definition.adapter.agentKinds||[],codeApiVersion:1,simulationStep:definition.simulationStep||.1}),
    subscribe: listener => {listeners.add(listener); return () => listeners.delete(listener);},
    snapshot, pause, play,
    async send(message) {
      if(message.type === 'generate') {rule(message.kind === 'content', 'Offline transport currently generates content data only'); return requestGeneration(message.target);}
      if(message.type === 'job') {rule(message.action === 'resume', 'Only resume is supported for local pending generation'); return retryGeneration();}
      rule(message.type === 'ping', 'Unsupported local message');
    },
    async resource(path) {
      const match = path.match(/^\/(resources|assets)\/([a-f0-9]{64})\.(png|glb|wav)$/); rule(match, 'Invalid resource path');
      const cached = await persistence.resource(match[2]); if(cached) return new Response(cached);
      const response = await fetchResource(path); rule(response.ok, 'Resource unavailable');
      const blob = await response.blob(), bytes = new Uint8Array(await blob.arrayBuffer());
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
      rule(hash === match[2], 'Resource hash mismatch'); await persistence.saveResource(hash, blob); return new Response(blob);
    },
    async close() {
      pause(); globalThis.removeEventListener?.('online', online);globalThis.document?.removeEventListener('visibilitychange', visibility);
      // Prevent further generation commits, then drain already enqueued writes.
      closing = true; await queue; listeners.clear(); persistence.close?.();
    },
  };
}
