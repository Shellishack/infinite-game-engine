import { randomUUID, createHash } from 'node:crypto';
import { diffChunkContent, mergeChunkContent } from './chunk-versions.js';

const copy = value => structuredClone(value);
const rule = (condition, message) => { if (!condition) throw new Error(message); };
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,79}$/.test(value);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Server-side authoring. Snapshots contain content, never harness credentials or player saves. */
export function createChunkAuthoring({ game, gameplay, contentContract, skill = '', harness, validateContent, verifyCandidate, snapshot } = {}) {
  rule(typeof game === 'string' && game.length > 0 && typeof contentContract === 'string' && contentContract.length > 0, 'Game and content contract are required');
  rule(typeof validateContent === 'function', 'A gameplay content validator is required');
  let document = snapshot ? copy(snapshot) : {
    format: 'infinite-games-authoring', version: 1, game, contentContract,
    slots: {}, candidates: {}, branches: { main: { selections: {}, base: {} } },
  };
  rule(document.format === 'infinite-games-authoring' && document.version === 1, 'Unsupported authoring snapshot');
  rule(document.game === game && document.contentContract === contentContract, 'Authoring contract mismatch');
  const branch = name => { rule(Object.hasOwn(document.branches, name), 'Unknown developer branch'); return document.branches[name]; };
  const candidate = key => { rule(Object.hasOwn(document.candidates, key), 'Unknown candidate'); return document.candidates[key]; };
  const slot = key => { rule(Object.hasOwn(document.slots, key), 'Unknown progression slot'); return document.slots[key]; };
  const context = () => ({ game, gameplay, contentContract });
  return {
    snapshot: () => copy(document),
    defineSlot(key, specification) {
      rule(id(key) && !Object.hasOwn(document.slots, key), 'Slot must have a unique safe id');
      rule(typeof specification.intent === 'string' && specification.intent.trim(), 'Slot intent is required');
      document.slots[key] = copy(specification);
    },
    async propose(key, content, { parent, source = 'bootstrap', feedback = '' } = {}) {
      const specification = copy(slot(key));
      rule(['bootstrap', 'community', 'harness'].includes(source), 'Unknown chunk source');
      if (parent) rule(candidate(parent).slot === key, 'Revision must belong to the same slot');
      const value = copy(content);
      rule(value && typeof value === 'object' && !Array.isArray(value), 'Chunk content must be an object');
      rule(JSON.stringify(value).length <= 1024 * 1024, 'Chunk content exceeds authoring limit');
      const result = await validateContent(copy(value), { ...context(), slot: specification });
      rule(result !== false && result?.passed !== false, 'Content validation failed');
      const revision = randomUUID();
      document.candidates[revision] = { revision, slot: key, content: value, hash: fingerprint(value), parent: parent || null, source, feedback, approved: false };
      return copy(document.candidates[revision]);
    },
    async generate(key, { count = 3, parent, feedback = '', preserve = [], signal } = {}) {
      const specification = copy(slot(key));
      rule(Number.isInteger(count) && count >= 1 && count <= 8, 'Generate 1–8 alternatives');
      rule(harness?.generate && harness.generationAvailable !== false && (!harness.capabilities || harness.capabilities.includes('content')), 'No content harness connected');
      const previous = parent ? copy(candidate(parent)) : null;
      if (previous) rule(previous.slot === key, 'Revision must belong to the same slot');
      rule(Array.isArray(preserve) && preserve.every(field => typeof field === 'string' && previous && Object.hasOwn(previous.content, field)), 'Preserved fields must exist in the parent');
      const generated = [];
      for (let alternative = 0; alternative < count; alternative++) {
        signal?.throwIfAborted();
        const content = await harness.generate({ skill: `${skill}\nPropose one bounded chunk for this slot. Respect its constraints and outcomes. Return content data only.`, context: { ...context(), slot: specification, alternative, previous: previous?.content, feedback, preserve, alternatives: generated.map(item => item.content) }, signal });
        signal?.throwIfAborted();
        for (const field of preserve) rule(equal(content?.[field], previous.content[field]), `Preserved field changed: ${field}`);
        generated.push(await this.propose(key, content, { parent, source: 'harness', feedback }));
      }
      return generated;
    },
    compare(key) {
      slot(key);
      return copy(Object.values(document.candidates).filter(item => item.slot === key));
    },
    diff(left, right) {
      const a = candidate(left), b = candidate(right);
      rule(a.slot === b.slot, 'Compare revisions of the same slot');
      return diffChunkContent(a.content, b.content);
    },
    async consolidate(left, right, { base, resolutions = {} } = {}) {
      const a = candidate(left), b = candidate(right);
      rule(a.slot === b.slot, 'Consolidate revisions of the same slot');
      function ancestors(revision) {
        const result = new Set(), pending = [revision];
        while (pending.length) { const key = pending.shift(); if (result.has(key)) continue; result.add(key); const item = candidate(key); pending.push(...(item.parents || (item.parent ? [item.parent] : []))); }
        return result;
      }
      const leftAncestors = ancestors(left), rightAncestors = ancestors(right);
      if (!base) {
        const common = [...leftAncestors].filter(key => rightAncestors.has(key));
        const closest = common.filter(key => !common.some(other => other !== key && ancestors(other).has(key)));
        rule(closest.length === 1, 'Choose an explicit common base for unrelated or ambiguous revisions');
        base = closest[0];
      }
      rule(leftAncestors.has(base) && rightAncestors.has(base) && candidate(base).slot === a.slot, 'Merge base must be a common ancestor');
      const result = mergeChunkContent(candidate(base).content, a.content, b.content, resolutions);
      if (!result.merged) return result;
      const proposal = await this.propose(a.slot, result.content, { parent: left, source: a.source, feedback: 'Consolidated revisions' });
      document.candidates[proposal.revision].parents = [left, right];
      document.candidates[proposal.revision].mergeBase = base;
      return { merged: true, conflicts: [], candidate: copy(document.candidates[proposal.revision]) };
    },
    select(key, revision, name = 'main') {
      slot(key); const selected = candidate(revision);
      rule(selected.slot === key && selected.approved, 'Only approved revisions can be selected');
      branch(name).selections[key] = revision;
      return copy(selected);
    },
    saveSelection(name, { owner, branch: branchName = 'main', selections } = {}) {
      rule(id(name) && typeof owner === 'string' && owner.length > 0 && owner.length <= 100, 'Selection name and owner are required');
      const chosen = copy(selections || branch(branchName).selections);
      rule(Object.keys(chosen).length > 0, 'Cannot save an empty selection');
      for (const [key, revision] of Object.entries(chosen)) { slot(key); const item = candidate(revision); rule(item.slot === key && item.approved, 'Saved selections require approved revisions'); }
      document.savedSelections ??= {};
      const key = `${owner}:${name}`;
      document.savedSelections[key] = { name, owner, selections: chosen };
      return copy(document.savedSelections[key]);
    },
    listSelections(owner) {
      rule(typeof owner === 'string' && owner.length > 0, 'Selection owner is required');
      return copy(Object.values(document.savedSelections || {}).filter(item => item.owner === owner));
    },
    restoreSelection(name, { owner, branch: branchName } = {}) {
      const saved = document.savedSelections?.[`${owner}:${name}`];
      rule(saved && saved.owner === owner, 'Saved selection not found for this owner');
      if (branchName) branch(branchName).selections = copy(saved.selections);
      return copy(saved);
    },
    async approve(revision, name = 'main') {
      const selected = copy(candidate(revision)); branch(name);
      const specification = copy(slot(selected.slot));
      const result = await validateContent(copy(selected.content), { ...context(), slot: specification });
      rule(result !== false && result?.passed !== false, 'Content validation failed');
      // Authoring approval is not publication: configured engine acceptance gates still apply.
      if (verifyCandidate) {
        const evidence = await verifyCandidate(copy(selected), context());
        rule(evidence?.passed === true, 'Candidate verification failed');
      }
      candidate(revision).approved = true;
      branch(name).selections[selected.slot] = revision;
      return copy(candidate(revision));
    },
    fork(name, from = 'main') {
      rule(id(name) && !Object.hasOwn(document.branches, name), 'Branch must have a unique safe id');
      const selections = copy(branch(from).selections);
      document.branches[name] = { selections, base: copy(selections), from };
    },
    merge(name, into = 'main', resolutions = {}) {
      const source = branch(name), target = branch(into);
      rule(source.from === into, 'Merge into the direct parent branch');
      const selections = copy(target.selections), conflicts = [];
      for (const key of new Set([...Object.keys(source.base), ...Object.keys(source.selections), ...Object.keys(target.selections)])) {
        const base = source.base[key], incoming = source.selections[key], current = target.selections[key];
        if (incoming === base || incoming === current) continue;
        if (current === base) selections[key] = incoming;
        else if (Object.hasOwn(resolutions, key) && [incoming, current].includes(resolutions[key])) selections[key] = resolutions[key];
        else conflicts.push({ slot: key, base, incoming, current });
      }
      if (conflicts.length) return { merged: false, conflicts };
      target.selections = selections;
      source.base = copy(selections); source.selections = copy(selections);
      return { merged: true, conflicts: [] };
    },
    release(graph, name = 'main') {
      const selections = branch(name).selections;
      const chunks = {};
      for (const node of graph.nodes || []) {
        const selected = candidate(selections[node.slot]);
        rule(selected.approved && selected.slot === node.slot, 'Release requires an approved revision for every slot');
        chunks[node.id] = copy(selected);
      }
      const release = { format: 'infinite-games-story', version: 1, game, contentContract, graph: copy(graph), chunks };
      validateStoryRelease(release);
      return release;
    },
  };
}

/** Validate explicit choices and reconvergence. Cycles require an explicit loop edge. */
export function validateStoryRelease(release) {
  rule(release?.format === 'infinite-games-story' && release.version === 1, 'Unsupported story release');
  const graph = release.graph;
  rule(Array.isArray(graph?.nodes) && graph.nodes.length > 0 && graph.nodes.length <= 10000 && Array.isArray(graph.edges), 'Invalid story graph');
  const nodes = new Map();
  for (const node of graph.nodes) {
    rule(id(node.id) && !nodes.has(node.id) && id(node.slot), 'Invalid or duplicate story node');
    nodes.set(node.id, node);
    const chunk = release.chunks?.[node.id];
    rule(chunk?.approved === true && chunk.slot === node.slot && chunk.hash === fingerprint(chunk.content), 'Missing or modified approved chunk');
  }
  rule(nodes.has(graph.entry), 'Unknown story entry');
  const edges = new Map(), choices = new Set();
  for (const edge of graph.edges) {
    rule(nodes.has(edge.from) && nodes.has(edge.to) && id(edge.choice), 'Dangling or invalid story edge');
    const key = `${edge.from}:${edge.choice}`;
    rule(!choices.has(key), 'Choice must be unique within a node'); choices.add(key);
    for (const facts of [edge.requires, edge.effects]) if (facts !== undefined) {
      rule(facts && typeof facts === 'object' && !Array.isArray(facts) && Object.entries(facts).every(([key, value]) => id(key) && (typeof value === 'boolean' || typeof value === 'string' || typeof value === 'number' && Number.isFinite(value))), 'Facts must be scalar values with safe names');
    }
    const chunk = release.chunks[edge.from];
    const outcomes = chunk.content.outcomes;
    rule(Array.isArray(outcomes) && outcomes.includes(edge.choice), 'Edge choice is not a chunk outcome');
    edges.set(edge.from, [...(edges.get(edge.from) || []), edge]);
  }
  for (const node of nodes.values()) {
    const outgoing = edges.get(node.id) || [];
    rule(node.terminal === true ? outgoing.length === 0 : outgoing.length > 0, 'Nonterminal dead end or terminal with outgoing edges');
    if (!node.terminal) {
      const outcomes = release.chunks[node.id].content.outcomes;
      rule(Array.isArray(outcomes) && new Set(outcomes).size === outcomes.length && outcomes.length === outgoing.length, 'Every chunk outcome requires a connection');
    }
  }
  const reachable = new Set([graph.entry]), pending = [graph.entry];
  while (pending.length) for (const edge of edges.get(pending.pop()) || []) if (!reachable.has(edge.to)) { reachable.add(edge.to); pending.push(edge.to); }
  rule(reachable.size === nodes.size, 'Unreachable story node');
  // Kahn's algorithm on non-loop edges avoids rejecting reconverging branches.
  const indegree = new Map([...nodes.keys()].map(key => [key, 0]));
  for (const edge of graph.edges) if (edge.loop !== true) indegree.set(edge.to, indegree.get(edge.to) + 1);
  const queue = [...indegree.keys()].filter(key => indegree.get(key) === 0); let visited = 0;
  while (queue.length) { const key = queue.pop(); visited++; for (const edge of edges.get(key) || []) if (edge.loop !== true) { indegree.set(edge.to, indegree.get(edge.to) - 1); if (indegree.get(edge.to) === 0) queue.push(edge.to); } }
  rule(visited === nodes.size, 'Story cycle requires an explicit loop edge');
  const canEnd = new Set(graph.nodes.filter(node => node.terminal === true).map(node => node.id));
  let changed = true;
  while (changed) { changed = false; for (const edge of graph.edges) if (canEnd.has(edge.to) && !canEnd.has(edge.from)) { canEnd.add(edge.from); changed = true; } }
  rule(canEnd.size === nodes.size, 'Every story node needs a path to an ending');
  return true;
}

/** Pure traversal for a game's authoritative adapter. Never executes generated code. */
export function createStorySession(release, facts = {}) {
  validateStoryRelease(release);
  return { releaseHash: fingerprint(release), node: release.graph.entry, facts: copy(facts), history: [] };
}
export function storyChoices(release, session) {
  rule(session.releaseHash === fingerprint(release), 'Story save belongs to a different release');
  return copy(release.graph.edges.filter(edge => edge.from === session.node && Object.entries(edge.requires || {}).every(([key, value]) => Object.hasOwn(session.facts, key) && session.facts[key] === value)));
}
export function advanceStory(release, session, choice) {
  const edge = storyChoices(release, session).find(edge => edge.choice === choice);
  rule(edge, 'Story choice is unavailable');
  return { ...copy(session), node: edge.to, facts: { ...copy(session.facts), ...copy(edge.effects || {}) }, history: [...copy(session.history), { from: edge.from, choice, to: edge.to }] };
}
