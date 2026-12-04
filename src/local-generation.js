import {copy, requireRule as rule, createWorldRuntime, connectPreparedRegion, starterPack, contentResourcePack} from './core.js';
import {codeHash} from './code-runtime.js';
import {createMemoryWorldStore} from './local-store.js';

export const LOCAL_CONTENT_FORMAT = 'infinite-games-local-content';
export async function readContentEnvelope(response) {
  const limit=1024*1024+16384,reader=response.body?.getReader();rule(reader,'Generation response has no body');
  const chunks=[];let total=0;
  try {while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;rule(total<=limit,'Generation response exceeds content limit');chunks.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
export function contentRequest(definition, world, target) {
  rule(typeof target==='string'&&/^[a-z0-9-]{1,80}$/.test(target), 'Invalid generation target');
  return {version:1, game:definition.id, rulesVersion:world.rulesVersion,
    contentContract:definition.contentContract || `${definition.id}/rules-${definition.rulesVersion}`,
    target, seed:world.seed, style:world.settings.generationStyle,
    context:definition.adapter.generationContext(world, target)};
}
export function validateLocalContent(definition, world, envelope) {
  rule(envelope?.format === LOCAL_CONTENT_FORMAT && envelope.version === 1, 'Unsupported content package');
  rule(envelope.game === definition.id && envelope.rulesVersion === world.rulesVersion &&
    envelope.contentContract === (definition.contentContract || `${definition.id}/rules-${definition.rulesVersion}`), 'Incompatible content package');
  rule(envelope.content && envelope.target === envelope.content.id && envelope.hash === codeHash(envelope.content), 'Content hash or target mismatch');
  // The envelope contains data only, never executable modules or player state.
  rule(Object.keys(envelope).every(k => ['format','version','game','rulesVersion','contentContract','target','content','hash','verification'].includes(k)), 'Unexpected content package fields');
  definition.adapter.validate(envelope.content, copy(world));
}
export function publishLocalContent(definition, world, envelope) {
  validateLocalContent(definition, world, envelope);
  rule(!world.chunks[envelope.target], 'Chunk already exists');
  definition.adapter.publish(world, copy(envelope.content));
  connectPreparedRegion(world, definition, envelope.target);
  const pack = contentResourcePack(definition,envelope.content,world.packs[world.chunks[world.state.regions[0].id]?.packId]||starterPack());
  world.packs[pack.id] ??= pack;
  world.chunks[envelope.target] = {id:envelope.target, packId:pack.id, history:[], content:copy(envelope.content), source:'remote-generation'};
}

/** Lets a desktop authority/host use a remote generation engine without moving saves. */
export function createRemoteContentHarness({definition,endpoint,accessKey='',fetch=globalThis.fetch}) {
  const url=new URL(endpoint);
  rule(url.protocol==='https:' || url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname),'Generation endpoint requires HTTPS (loopback HTTP is allowed)');
  rule(!url.username&&!url.password&&!url.search&&!url.hash,'Generation endpoint cannot contain credentials or query parameters');
  return {capabilities:['content'],async generate({context,signal}) {
    const request={version:1,game:definition.id,rulesVersion:context.rulesVersion || definition.rulesVersion,
      contentContract:definition.contentContract || `${definition.id}/rules-${definition.rulesVersion}`,seed:context.seed,style:context.style,target:context.target,context:context.state};
    const response=await fetch(url.href.replace(/\/$/,'')+'/api/local-generation',{method:'POST',headers:{'Content-Type':'application/json',...(accessKey?{Authorization:'Bearer '+accessKey}:{})},body:JSON.stringify(request),signal:signal || AbortSignal.timeout(180000)});
    rule(response.ok,'Generation server rejected request ('+response.status+')');
    const envelope=await readContentEnvelope(response);
    rule(envelope.format===LOCAL_CONTENT_FORMAT&&envelope.version===1&&envelope.game===request.game&&envelope.rulesVersion===request.rulesVersion&&envelope.contentContract===request.contentContract&&envelope.target===request.target&&envelope.hash===codeHash(envelope.content),'Invalid remote generation package');
    return envelope.content;
  }};
}

/** Server-side stateless generation. Adapter reconstructs validation context, never a save. */
export function createLocalGenerationService({definition, harness, verifyCandidate}) {
  let active = 0;
  return async function generate(input, {signal} = {}) {
    rule(Buffer.byteLength(JSON.stringify(input)) <= 1024*1024, 'Generation context exceeds 1 MiB');
    rule(input?.version === 1 && input.game === definition.id && input.rulesVersion === definition.rulesVersion &&
      input.contentContract === (definition.contentContract || `${definition.id}/rules-${definition.rulesVersion}`), 'Incompatible generation request');
    rule(Object.keys(input).every(k => ['version','game','rulesVersion','contentContract','target','seed','style','context'].includes(k)), 'Unexpected generation request fields');
    rule(typeof input.target==='string'&&/^[a-z0-9-]{1,80}$/.test(input.target) && typeof input.seed === 'string' && input.seed.length >= 8 && input.seed.length <= 700, 'Invalid generation request');
    rule(typeof input.style === 'string' && /^[a-zA-Z0-9 -]{1,60}$/.test(input.style), 'Invalid generation style');
    rule(typeof definition.adapter.localGenerationWorld === 'function', 'Game adapter must implement localGenerationWorld for standalone generation');
    rule(harness.capabilities.includes('content'), 'Connected harness cannot generate content');
    rule(active < 2, 'Generation service busy; retry later'); active++;
    try {
      const runtime = createWorldRuntime({definition, store:createMemoryWorldStore()});
      const world = runtime.create(input.seed);
      world.state = definition.adapter.localGenerationWorld(copy(input.context), input.seed);
      const content = await harness.generate({skill:definition.skill + '\nReturn game content data only. No executable rules.', context:{...copy(input), gameplay:definition.gameplay}, signal});
      rule(Buffer.byteLength(JSON.stringify(content)) <= 1024*1024, 'Generated content exceeds 1 MiB');
      const envelope = {format:LOCAL_CONTENT_FORMAT, version:1, game:definition.id, rulesVersion:definition.rulesVersion,
        contentContract:input.contentContract, target:input.target, content, hash:codeHash(content)};
      publishLocalContent(definition, world, envelope);
      if (definition.verificationProfile) {
        rule(verifyCandidate, 'Candidate verification required for standalone generation');
        const result = await verifyCandidate({world, target:input.target, signal});
        rule(result?.passed === true, 'Candidate acceptance failed'); envelope.verification = {passed:true, suite:result.suite};
      }
      return envelope;
    } finally { active--; }
  };
}
