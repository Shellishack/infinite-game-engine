import { requireRule } from './core.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

const key = ({ id, version }) => `${id}@${version}`;
const validId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const validVersion = value => typeof value === 'string' && /^[0-9]+(?:\.[0-9]+){0,2}$/.test(value);
const compositionHash = value => bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(value))));
const unique = (values, label) => {
  requireRule(Array.isArray(values) && values.every(validId), `Invalid ${label}`);
  requireRule(new Set(values).size === values.length, `Duplicate ${label}`);
};
const ref = (value, label) => {
  requireRule(value && validId(value.id) && validVersion(value.version), `Invalid ${label} reference`);
  return { id: value.id, version: value.version };
};

/** Registrations are local executable contracts. Manifests only contain versioned references. */
export function createCompositionCatalog({ gameplay = [], styles = [], integrations = [] } = {}) {
  const register = (entries, kind) => {
    const map = new Map();
    for (const entry of entries) {
      ref(entry, kind);
      unique(entry.provides || [], `${kind} capabilities`);
      unique(entry.requires || [], `${kind} requirements`);
      if (kind === 'gameplay') {
        unique(entry.owns || [], 'gameplay ownership');
        requireRule(Array.isArray(entry.events || []) && (entry.events || []).every(event => typeof event === 'string' && /^[a-z0-9-]+:[a-z0-9-]+$/.test(event)), 'Invalid gameplay event subscriptions');
        requireRule(new Set(entry.events || []).size === (entry.events || []).length, 'Duplicate gameplay event subscriptions');
        requireRule(Array.isArray(entry.actions || []) && (entry.actions || []).every(action => typeof action === 'string' && /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(action)), 'Invalid gameplay actions');
        requireRule(new Set(entry.actions || []).size === (entry.actions || []).length, 'Duplicate gameplay actions');
        requireRule(typeof entry.initial === 'function' && typeof entry.act === 'function', `Gameplay ${entry.id} needs initial and act`);
      }
      if (kind === 'style') requireRule(typeof entry.initial === 'function' && entry.ports && typeof entry.ports === 'object' && !Array.isArray(entry.ports), `Style ${entry.id} needs initial and ports`);
      if (kind === 'integration') {
        unique(entry.connects || [], 'integration participants');
        requireRule(entry.connects.length >= 2, `Integration ${entry.id} needs two gameplay participants`);
        requireRule(typeof entry.onEvent === 'function' || typeof entry.tick === 'function', `Integration ${entry.id} needs an event or tick rule`);
      }
      requireRule(!map.has(key(entry)), `Duplicate ${kind} ${key(entry)}`);
      map.set(key(entry), entry);
    }
    return map;
  };
  return { gameplay: register(gameplay, 'gameplay'), styles: register(styles, 'style'), integrations: register(integrations, 'integration') };
}

/** Safe metadata for a game picker; executable callbacks stay in the host registry. */
export function listCompositionCatalog(catalog) {
  const summary = entry => ({ id: entry.id, version: entry.version, name: entry.name || entry.id, experimental: !!entry.experimental,
    provides: [...(entry.provides || [])], requires: [...(entry.requires || [])] });
  return {
    gameplay: [...catalog.gameplay.values()].map(summary),
    styles: [...catalog.styles.values()].map(entry => ({ ...summary(entry), viewMode: entry.viewMode || '2d' })),
  };
}

function resolveEntry(map, value, label) {
  const selected = map.get(key(ref(value, label)));
  requireRule(selected, `Unknown ${label} ${key(value)}`);
  return selected;
}

/** Fail closed before creating a world; no model output may add executable modules. */
export function resolveGameComposition(manifest, catalog) {
  requireRule(manifest && validId(manifest.id) && validVersion(manifest.version), 'Invalid game composition');
  requireRule(Array.isArray(manifest.gameplay) && manifest.gameplay.length > 0, 'Choose at least one gameplay module');
  requireRule(manifest.integrations === undefined || Array.isArray(manifest.integrations), 'Invalid integration list');
  requireRule(manifest.gameplay.filter(item => item.role === 'primary').length === 1, 'Choose exactly one primary gameplay module');
  requireRule(manifest.gameplay.every(item => ['primary', 'supporting'].includes(item.role)), 'Invalid gameplay role');
  const gameplay = manifest.gameplay.map(item => resolveEntry(catalog.gameplay, item, 'gameplay'));
  unique(gameplay.map(item => item.id), 'selected gameplay');
  const style = resolveEntry(catalog.styles, manifest.style, 'style');
  const integrations = (manifest.integrations || []).map(item => resolveEntry(catalog.integrations, item, 'integration'));
  unique(integrations.map(item => item.id), 'selected integrations');
  const selected = new Set(gameplay.map(item => item.id));
  const eventSources = new Set([...selected, ...integrations.map(item => item.id)]);
  for (const entry of gameplay) for (const event of entry.events || [])
    requireRule(eventSources.has(event.split(':')[0]), `${entry.id} subscribes to an unselected event source`);
  const providers = new Map(), owners = new Map(), actions = new Map();
  for (const entry of [style, ...gameplay]) for (const capability of entry.provides || []) {
    requireRule(!providers.has(capability), `Capability ${capability} has multiple providers`);
    providers.set(capability, entry.id);
  }
  for (const entry of [style, ...gameplay]) for (const capability of entry.requires || [])
    requireRule(providers.has(capability), `${entry.id} requires missing capability ${capability}`);
  for (const entry of gameplay) {
    for (const resource of entry.owns || []) {
      requireRule(!owners.has(resource), `Resource ${resource} has multiple owners`);
      owners.set(resource, entry.id);
    }
    for (const action of entry.actions || []) {
      requireRule(action.startsWith(`${entry.id}:`), `Action ${action} must use the ${entry.id} namespace`);
      requireRule(!actions.has(action), `Action ${action} has multiple owners`);
      actions.set(action, entry);
    }
  }
  const links = new Map(gameplay.map(entry => [entry.id, new Set()]));
  for (const entry of integrations) {
    requireRule(entry.connects.every(id => selected.has(id)), `Integration ${entry.id} has an unselected participant`);
    for (const a of entry.connects) for (const b of entry.connects) if (a !== b) links.get(a).add(b);
  }
  const reached = new Set([gameplay[0].id]), pending = [gameplay[0].id];
  while (pending.length) for (const next of links.get(pending.shift())) if (!reached.has(next)) { reached.add(next); pending.push(next); }
  requireRule(reached.size === gameplay.length, 'Gameplay modules need integration contracts connecting them');
  const pinned = {
    id: manifest.id, version: manifest.version,
    gameplay: manifest.gameplay.map(item => ({ ...ref(item, 'gameplay'), role: item.role })),
    style: ref(manifest.style, 'style'),
    integrations: (manifest.integrations || []).map(item => ref(item, 'integration')),
  };
  return { pinned, gameplay, style, integrations, actions, providers, owners };
}

export function checkGameComposition(manifest, catalog) {
  try {
    const resolved = resolveGameComposition(manifest, catalog);
    return { status: [resolved.style, ...resolved.gameplay, ...resolved.integrations].some(entry => entry.experimental) ? 'experimental' : 'supported', composition: resolved.pinned };
  } catch (error) {
    return { status: 'unsupported', reason: error.message };
  }
}

export function composeGameDefinition(manifest, catalog) {
  const resolved = resolveGameComposition(manifest, catalog);
  const { pinned, gameplay, style, integrations, actions } = resolved;
  const ports = (spatial, player) => Object.fromEntries(Object.entries(style.ports).map(([name, operation]) => {
    requireRule(typeof operation === 'function', `Invalid style port ${name}`);
    return [name, (...args) => operation({ spatial, player }, ...args)];
  }));
  function dispatch(draft, player, initialEvents) {
    const events = [...initialEvents]; let handled = 0;
    while (events.length) {
      requireRule(++handled <= 100, 'Composition event limit reached');
      const event = events.shift();
      requireRule(event && typeof event.type === 'string' && event.type.length <= 80, 'Invalid composition event');
      for (const entry of gameplay) if (entry.onEvent && (entry.events || []).includes(`${event.source}:${event.type}`)) {
        const emitted = [];
        entry.onEvent({ state: draft.modules[entry.id], player, event: structuredClone(event),
          read: id => structuredClone(draft.modules[id]), ports: ports(draft.spatial, player),
          emit: (type, payload = null) => emitted.push({ source: entry.id, type, payload: structuredClone(payload) }) });
        events.push(...emitted);
      }
      for (const entry of integrations) if (entry.connects.includes(event.source) && entry.onEvent) {
        const emitted = [];
        entry.onEvent({ state: draft.integrations[entry.id], player, event: structuredClone(event),
          read: id => structuredClone(draft.modules[id]), ports: ports(draft.spatial, player),
          emit: (type, payload = null) => emitted.push({ source: entry.id, type, payload: structuredClone(payload) }) });
        events.push(...emitted);
      }
    }
  }
  function invoke(entry, hook, world, draft, player, value) {
    if (!entry[hook]) return;
    const emitted = [];
    entry[hook]({ state: draft.modules[entry.id], player, value, spatial: structuredClone(draft.spatial),
      read: id => structuredClone(draft.modules[id]), ports: ports(draft.spatial, player),
      emit: (type, payload = null) => emitted.push({ source: entry.id, type, payload: structuredClone(payload) }) });
    dispatch(draft, player, emitted);
  }
  const adapter = {
    id: pinned.id,
    initial(seed) {
      const start = style.initial(seed);
      requireRule(start && Array.isArray(start.regions) && start.regions.length && Array.isArray(start.entities), 'Style must provide regions and entities');
      return { regions: structuredClone(start.regions), entities: structuredClone(start.entities), spatial: structuredClone(start.spatial || {}),
        modules: Object.fromEntries(gameplay.map(entry => [entry.id, structuredClone(entry.initial(seed))])),
        integrations: Object.fromEntries(integrations.map(entry => [entry.id, structuredClone(entry.initial?.(seed) || {})])) };
    },
    join(world, player) { style.join?.(world.state.spatial, player); for (const entry of gameplay) entry.join?.(world.state.modules[entry.id], player); },
    act(world, player, action) {
      const entry = actions.get(action.kind);
      requireRule(entry, `Unsupported gameplay action ${action.kind}`);
      const draft = structuredClone(world.state), nextPlayer = structuredClone(player);
      invoke(entry, 'act', world, draft, nextPlayer, structuredClone(action));
      world.state = draft; Object.assign(player, nextPlayer);
    },
    tick(world, seconds) {
      const draft = structuredClone(world.state);
      for (const entry of gameplay) invoke(entry, 'tick', world, draft, null, seconds);
      for (const entry of integrations) if (entry.tick) {
        const emitted = [];
        entry.tick({ state: draft.integrations[entry.id], seconds, read: id => structuredClone(draft.modules[id]),
          emit: (type, payload = null) => emitted.push({ source: entry.id, type, payload: structuredClone(payload) }) });
        dispatch(draft, null, emitted);
      }
      world.state = draft;
    },
    generationContext(world, target) { return { composition: pinned, style: style.generationContext?.(world.state.spatial, target) || null,
      gameplay: Object.fromEntries(gameplay.map(entry => [entry.id, entry.generationContext?.(structuredClone(world.state.modules[entry.id]), target) || null])) }; },
    validate(candidate, world) {
      requireRule(candidate && typeof candidate === 'object' && candidate.modules && typeof candidate.modules === 'object', 'Composition content needs modules');
      const ids = Object.keys(candidate.modules);
      requireRule(ids.length > 0 && ids.every(id => gameplay.some(entry => entry.id === id)), 'Invalid composition content modules');
      style.validateContent?.(candidate, world.state.spatial);
      for (const entry of gameplay) if (Object.hasOwn(candidate.modules, entry.id)) {
        requireRule(typeof entry.validate === 'function', `${entry.id} has no content validator`);
        entry.validate(candidate.modules[entry.id], structuredClone(world.state.modules[entry.id]), world.state.spatial);
      }
      for (const entry of integrations) entry.validateContent?.(candidate, world.state);
    },
    publish(world, candidate) {
      adapter.validate(candidate, world);
      const draft = structuredClone(world.state);
      for (const entry of gameplay) if (Object.hasOwn(candidate.modules, entry.id)) {
        requireRule(typeof entry.publish === 'function', `${entry.id} has no content publisher`);
        entry.publish(draft.modules[entry.id], structuredClone(candidate.modules[entry.id]), draft.spatial);
      }
      world.state = draft;
    },
  };
  return { version: 1, id: pinned.id, name: manifest.name || pinned.id, rulesVersion: manifest.rulesVersion || 1,
    defaultView: style.viewMode || '2d', supportedViews: [style.viewMode || '2d'], modules: gameplay.map(entry => entry.id),
    composition: pinned, contentContract: `${pinned.id}/composition-${compositionHash(pinned).slice(0, 16)}`,
    adapter, skill: gameplay.map(entry => entry.skill || '').filter(Boolean).join('\n\n') };
}
