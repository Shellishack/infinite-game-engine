import {initializeGameCode,generatedAction,generatedTick,runBehaviors} from './game-code.js';
import {engineAttribution} from './engine-attribution.js';
// Platform-neutral simulation; persistence and generation I/O are injected.
const randomUUID = () => {
  if(globalThis.crypto.randomUUID)return globalThis.crypto.randomUUID();
  const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;
  bytes[8]=(bytes[8]&63)|128;
  const hex=[...bytes].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
};
export const copy = value => structuredClone(value);
export function requireRule(condition, message) { if (!condition) throw new Error(message); }
export function spend(inventory, costs) {
  for (const [item, count] of Object.entries(costs)) requireRule(Number.isSafeInteger(count) && count >= 0 && (inventory[item] || 0) >= count, `Need ${count} ${item}`);
  for (const [item, count] of Object.entries(costs)) inventory[item] -= count;
}
export function give(inventory, items) { for (const [item, count] of Object.entries(items)) { requireRule(Number.isSafeInteger(count) && count >= 0, 'Invalid quantity'); inventory[item] = (inventory[item] || 0) + count; } }
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const near = (a, b, range = 2) => requireRule(distance(a, b) <= range, 'Move closer first');
export function lineOfSight(entities, source, target) {
  const steps = Math.ceil(distance(source, target) * 2);
  for (let i = 1; i < steps; i++) { const x = Math.round(source.x + (target.x - source.x) * i / steps), z = Math.round(source.z + (target.z - source.z) * i / steps); if (entities.some(e => e.solid && e.region === source.region && e.x === x && e.z === z)) return false; }
  return true;
}
export function move(world, player, action) {
  requireRule(Number.isInteger(action.dx) && Number.isInteger(action.dz) && Math.abs(action.dx) + Math.abs(action.dz) === 1, 'Move one cell at a time');
  requireRule(!player.downed, 'You need revival');
  const next = { x: player.x + action.dx, z: player.z + action.dz, y: player.y };
  requireRule(next.x >= 0 && next.z >= 0 && next.x < 24 && next.z < 18, 'World boundary');
  requireRule(!world.state.entities.some(e => e.region === player.region && e.solid && e.x === next.x && e.z === next.z), 'Path blocked');
  requireRule(!(world.state.collision?.[player.region]||[]).some(([x,z])=>x===next.x&&z===next.z),'Path blocked');
  player.facing={dx:action.dx,dz:action.dz};
  Object.assign(player, next);
}
export function entity(world, id, player) {
  const result = world.state.entities.find(e => e.id === id);
  requireRule(result && result.region === player.region, 'Object not in this region');
  near(player, result); return result;
}
export function log(world, text) { world.events.push({ sequence: world.sequence++, text, tick: world.tick }); world.events = world.events.slice(-100); }
export function connectPreparedRegion(world, definition, regionId) {
  const home = world.state.regions[0], region = world.state.regions.find(r => r.id === regionId);
  requireRule(home && region && home.id !== regionId, 'Invalid region connection');
  const z = definition.adapter.spawnZ ?? 3;
  function gate(source, destination, suffix, name) {
    const id = `${regionId}-${suffix}`;
    if (world.state.entities.some(e => e.id === id)) return;
    const candidates = [4, 5, 2, 6, 1, 7, 0, ...Array.from({length:16}, (_, i) => i + 8)];
    const x = candidates.find(x => !world.state.entities.some(e => e.region === source && e.x === x && e.z === z) && !(world.state.collision?.[source] || []).some(([a,b]) => a === x && b === z));
    requireRule(x !== undefined, 'No free entrance on the arrival path');
    world.state.entities.push({id, kind:'portal', name, region:source, x, y:0, z, destination});
  }
  gate(regionId, home.id, 'return', 'Return to starting region');
  gate(home.id, regionId, 'entrance', `Visit ${region.name}`);
}
export function starterPack(style = 'original') {
  return { version: 1, id: `authored-${style}`, revision: 1, style, palette: ['#264b45', '#91b27a', '#dfbe72', '#719ca5'], resources: [], provenance: { source: 'original-authored', license: 'MIT' } };
}
// Trusted game adapters can attach verified immutable media to data chunks.
export function contentResourcePack(definition,content,fallback=starterPack()){
  const resources=definition.adapter.contentResources?.(content);
  if(!resources?.length)return fallback;
  requireRule(Array.isArray(resources)&&resources.length<=24,'Invalid content resources');
  for(const r of resources)requireRule(['image','sprite','model','animation','music','sound'].includes(r.role)&&['png','glb','wav'].includes(r.format)&&/^[a-f0-9]{64}$/.test(r.hash)&&r.url===`/resources/${r.hash}.${r.format}`&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&r.bytes<=16*1024*1024,'Invalid content resource reference');
  return {...copy(fallback),id:'content-'+content.id,resources:copy(resources),provenance:copy(content.provenance||{source:'generated-content'})};
}
export function applyGameAction(world, definition, playerId, action, onlinePlayers = new Set()) {
  const player = world.players[playerId]; requireRule(player && action && typeof action.kind === 'string', 'Invalid player/action');
  initializeGameCode(world, definition);
        if (!['sleep', 'settings', 'remove-player'].includes(action.kind)) player.sleep = false;
        if (action.kind === 'wake') { player.sleep = false; }
        else if (action.kind === 'move') { requireRule(world.tick - (player.lastMoveTick ?? -100) >= 2, 'Move cooldown'); if (definition.adapter.move) definition.adapter.move(world,player,action); else move(world, player, action); player.lastMoveTick = world.tick; }
        else if (action.kind === 'portal') {
          const gate = entity(world,action.id,player); requireRule(gate.kind === 'portal', 'Not a travel gate'); const region=world.state.regions.find(r=>r.id===gate.destination); requireRule(region && (region.tier || 0)<=(world.state.tier || 0),'Region locked'); player.region=region.id;player.x=3;player.z=definition.adapter.spawnZ ?? 3;player.y=0;
        }
        else if (action.kind === 'travel') {
          const region = world.state.regions.find(r => r.id === action.region); requireRule(region && (region.tier || 0) <= (world.state.tier || 0), 'Region locked');
          requireRule(!region.interior, 'Use the building doorway to enter');
          requireRule(player.x <= 4 && player.z <= 4, 'Return to the arrival point to travel'); player.region = region.id; player.x = 3; player.z = 3;
        } else if (action.kind === 'settings') {
          requireRule(player.host, 'Only host can change generation settings');
          requireRule(typeof action.style === 'string' && /^[a-zA-Z0-9 -]{1,60}$/.test(action.style), 'Invalid style');
          world.settings.generationStyle = action.style; world.settings.generationEnabled = !!action.enabled;
          world.settings.prefetch = !!action.prefetch;
          world.settings.communityReuse = !!action.communityReuse;
        } else if (action.kind === 'remove-player') {
          requireRule(player.host && action.player !== player.id && !onlinePlayers.has(action.player), 'Only disconnected guests can be removed'); delete world.players[action.player];
        } else if (!generatedAction(world, definition, player, action)) definition.adapter.act(world, player, action, onlinePlayers);
}
export function applyGameTick(world, definition, seconds = definition.simulationStep||.1, onlinePlayers = new Set(Object.keys(world.players))) {
  requireRule(Number.isFinite(seconds) && seconds > 0 && seconds <= .25, 'Invalid fixed step');
  initializeGameCode(world, definition); world.tick++;
  definition.adapter.tick?.(world, seconds, onlinePlayers);
  generatedTick(world, definition, seconds); runBehaviors(world, definition);
}
export function createWorldRuntime({ definition, store }) {
  const online = new Map();
  function mutate(id, work,options) {
    return store.transaction(() => { const world = store.load(id); requireRule(world && world.game === definition.id, 'World not found');if(definition.composition)requireRule(JSON.stringify(world.composition)===JSON.stringify(definition.composition),'World composition changed; migration required'); definition.adapter.upgrade?.(world); initializeGameCode(world, definition); if (definition.assets) { const id=definition.assets.id;world.packs[id]??={...starterPack(),id,resources:copy(definition.assets.resources),provenance:copy(definition.assets.provenance),revision:2};for(const chunk of Object.values(world.chunks))if(chunk.packId==='authored-original'){chunk.history.push(chunk.packId);chunk.packId=id;} } const result = work(world); world.revision++; store.save(world); return result ?? world; },options);
  }
  return {
    definition, store, online, mutate, engineAttribution,
    create(seed) {
      requireRule(typeof seed === 'string' && seed.trim().length >= 8 && seed.length <= 700, 'Seed must be 8–700 characters');
      const world = { version: 1, id: randomUUID(), game: definition.id, rulesVersion: definition.rulesVersion, ...(definition.composition ? {composition:copy(definition.composition)} : {}), simulationStep:definition.simulationStep||.1, seed: seed.trim(), revision: 0, tick: 0, sequence: 0, players: {}, receipts: {}, state: definition.adapter.initial(seed.trim()), jobs: {}, chunks: {}, packs: {}, settings: { generationStyle: 'original', generationEnabled: false, prefetch: false, concurrency: 2, jobLimit: 30 }, events: [] };
      const pack = starterPack();
      if (definition.assets) { pack.id=definition.assets.id;pack.resources=copy(definition.assets.resources);pack.provenance=copy(definition.assets.provenance);pack.revision=2; }
      world.packs[pack.id] = pack;
      if (definition.palette) pack.palette = [...definition.palette];
      for (const region of world.state.regions) world.chunks[region.id] = { id: region.id, packId: pack.id, history: [] };
      initializeGameCode(world, definition); store.save(world); return world;
    },
    join(id, name, token) {
      return mutate(id, world => {
        if (token) { const player = Object.values(world.players).find(p => p.token === token); requireRule(player, 'Invalid reconnect token'); definition.adapter.reconnect?.(world,player);return player; }
        requireRule(Object.keys(world.players).length < 4, 'World already has four players');
        requireRule(typeof name === 'string' && name.trim().length > 0 && name.length <= 30, 'Name must be 1–30 characters');
        const player = { id: randomUUID(), token: randomUUID(), name: name.trim(), host: Object.keys(world.players).length === 0, region: world.state.regions[0].id, x: 3, y: 0, z: 3, hp: 100, stamina: 100, hunger: 0, thirst: 0, inventory: {}, relations: {}, sleep: false };
        definition.adapter.join?.(world, player); world.players[player.id] = player; log(world, `${player.name} joined.`); return player;
      });
    },
    act(id, token, receipt, action) {
      requireRule(typeof receipt === 'string' && receipt.length > 0 && receipt.length <= 100, 'Action id required');
      return mutate(id, world => {
        const player = Object.values(world.players).find(p => p.token === token); requireRule(player, 'Invalid session');
        const key = `${player.id}:${receipt}`;
        if (store.hasReceipt?store.hasReceipt(id,key):Object.hasOwn(world.receipts, key)) return world;
        requireRule(action && typeof action.kind === 'string', 'Invalid action');
        applyGameAction(world, definition, player.id, action, online.get(id) || new Set());
        const sequence=world.sequence++;if(store.recordReceipt)store.recordReceipt(id,key,sequence);else{world.receipts[key]=sequence;if(Object.keys(world.receipts).length>10000)delete world.receipts[Object.keys(world.receipts)[0]];}
        return world;
      },{defer:!!definition.adapter.transientActions?.includes(action?.kind)});
    },
    disconnect(id,playerId){online.get(id)?.delete(playerId);if(definition.adapter.disconnect)return mutate(id,world=>definition.adapter.disconnect(world,world.players[playerId]));},
    tick(id, seconds = definition.simulationStep||.1, count = 1) {
      requireRule(Number.isInteger(count)&&count>=1&&count<=5,'Invalid simulation batch');
      if (!online.get(id)?.size) return;
      return mutate(id, world => { for(let n=0;n<count;n++)applyGameTick(world, definition, seconds, online.get(id)); },{defer:true});
    },
    view(id) { const world = store.load(id); requireRule(world, 'World not found'); for (const p of Object.values(world.players)) { delete p.token; p.online = online.get(id)?.has(p.id) || false; } delete world.receipts; delete world.extensionBackups; for(const job of Object.values(world.codeJobs||{}))delete job.context; for (const job of Object.values(world.jobs)) { delete job.context; delete job.snapshot; } return world; },
  };
}
