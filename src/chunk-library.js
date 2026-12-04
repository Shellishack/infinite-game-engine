import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createChunkAuthoring, validateStoryRelease } from './authoring.js';
import { createSelectionBundle, validateSelectionBundle } from './chunk-sharing.js';
import { createPlayerChunkLibrary } from './player-chunks.js';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clone = value => structuredClone(value);
const rule = (ok, message) => { if (!ok) throw new Error(message); };
async function json(path) { return JSON.parse(await readFile(path, 'utf8')); }
async function atomicJson(path, value) {
  const temp = `${path}.${randomUUID()}.tmp`;
  try { await writeFile(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); await rename(temp, path); }
  finally { await rm(temp, { force: true }); }
}

/** Persistent server-only chunk repository; independent of any gameplay type or Git installation. */
export async function createChunkLibrary({ root, game, gameplay, rulesVersion = 1, contentContract, skill, harness, validateContent, verifyCandidate } = {}) {
  rule(typeof root === 'string', 'Chunk library root is required');
  const directory = resolve(root), objects = join(directory, 'objects'), manifest = join(directory, 'authoring.json');
  await mkdir(objects, { recursive: true });
  const options = { game, gameplay, contentContract, skill, harness, validateContent, verifyCandidate };
  const empty = createChunkAuthoring(options).snapshot();
  let queue = Promise.resolve();
  async function put(value) {
    const key = hash(value), path = join(objects, `${key}.json`);
    try { rule(hash(await json(path)) === key, 'Corrupt content object'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; await atomicJson(path, value); }
    return key;
  }
  async function get(key) {
    rule(typeof key === 'string' && /^[a-f0-9]{64}$/.test(key), 'Invalid object hash');
    const value = await json(join(objects, `${key}.json`));
    rule(hash(value) === key, 'Content object hash mismatch'); return value;
  }
  async function read() {
    let stored;
    try { stored = await json(manifest); } catch (error) { if (error.code === 'ENOENT') return { document: clone(empty), releases: {} }; throw error; }
    rule(stored.format === 'infinite-games-chunk-library' && stored.version === 1, 'Unsupported chunk library');
    const document = clone(stored.document);
    for (const candidate of Object.values(document.candidates)) {
      candidate.content = await get(candidate.object);
      rule(hash(candidate.content) === candidate.hash, 'Candidate content hash mismatch'); delete candidate.object;
    }
    createChunkAuthoring({ ...options, snapshot: document });
    return { document, releases: stored.releases };
  }
  async function save(document, releases) {
    const stored = clone(document);
    for (const candidate of Object.values(stored.candidates)) { candidate.object = await put(candidate.content); delete candidate.content; }
    await atomicJson(manifest, { format: 'infinite-games-chunk-library', version: 1, document: stored, releases });
  }
  function mutate(work) {
    const task = queue.then(async () => {
      // A second process fails explicitly instead of overwriting this process's branch selections.
      const lock = join(directory, '.writer-lock');
      try { await mkdir(lock); } catch (error) { if (error.code === 'EEXIST') throw new Error('Chunk library has another writer; retry after it finishes'); throw error; }
      try {
        const { document, releases } = await read();
        const author = createChunkAuthoring({ ...options, snapshot: document });
        const result = await work(author, releases);
        await save(author.snapshot(), releases);
        return clone(result);
      } finally { await rm(lock, { recursive: true, force: true }); }
    });
    queue = task.catch(() => {}); return task;
  }
  const library = {
    root: directory,
    forPlayer: owner => createPlayerChunkLibrary(library, { owner }),
    capabilities: { generation: Boolean(harness?.generate && harness.generationAvailable !== false && (!harness.capabilities || harness.capabilities.includes('content'))) },
    defineSlot: (key, specification) => mutate(author => { author.defineSlot(key, specification); return specification; }),
    propose: (key, content, provenance) => mutate(author => author.propose(key, content, provenance)),
    generate: (key, request) => mutate(async author => author.generate(key, request)),
    approve: (revision, branch) => mutate(author => author.approve(revision, branch)),
    fork: (name, from) => mutate(author => { author.fork(name, from); return { name, from: from || 'main' }; }),
    merge: (name, into, resolutions) => mutate(author => author.merge(name, into, resolutions)),
    consolidate: (left, right, request) => mutate(author => author.consolidate(left, right, request)),
    select: (key, revision, branch) => mutate(author => author.select(key, revision, branch)),
    saveSelection: (name, request) => mutate(author => author.saveSelection(name, request)),
    restoreSelection: (name, request) => mutate(author => author.restoreSelection(name, request)),
    async listSelections(owner) { await queue; return createChunkAuthoring({ ...options, snapshot: (await read()).document }).listSelections(owner); },
    async diff(left, right) { await queue; return createChunkAuthoring({ ...options, snapshot: (await read()).document }).diff(left, right); },
    async exportSelection(name, { owner, metadata } = {}) {
      await queue; const { document } = await read();
      const saved = createChunkAuthoring({ ...options, snapshot: document }).restoreSelection(name, { owner });
      return createSelectionBundle({ document, selections: saved.selections, metadata, compatibility: { gameId: game, rulesVersion, contentContract, gameplayHash: gameplay?.hash } });
    },
    importSelection: (bundle, { branch } = {}) => mutate(async author => {
      rule(typeof branch === 'string', 'Import into a new developer branch');
      await validateSelectionBundle(bundle, { gameId: game, rulesVersion, contentContract });
      const initial = author.snapshot(); author.fork(branch);
      // Shared content becomes locally validated drafts. Remote approval is never trusted.
      const revisions = {};
      for (const item of bundle.payload.chunks) {
        if (!Object.hasOwn(initial.slots, item.slot)) author.defineSlot(item.slot, { intent: `Imported reusable chunk: ${item.slot}` });
        const proposal = await author.propose(item.slot, item.package.payload.content, { source: 'community' });
        revisions[item.slot] = proposal.revision;
      }
      return { branch, revisions };
    }),
    async snapshot() { await queue; return clone((await read()).document); },
    async compare(key) { await queue; return createChunkAuthoring({ ...options, snapshot: (await read()).document }).compare(key); },
    async loadChunk(key, { branch = 'main', revision } = {}) {
      await queue; const { document } = await read();
      const selected = revision || document.branches[branch]?.selections[key];
      const candidate = document.candidates[selected];
      rule(candidate?.slot === key && candidate.approved === true, 'No approved chunk revision selected');
      const result = await validateContent(clone(candidate.content), { game, gameplay, contentContract, slot: clone(document.slots[key]) });
      rule(result !== false && result?.passed !== false, 'Loaded chunk failed validation');
      return clone(candidate);
    },
    publishRelease: (graph, branch) => mutate(async (author, releases) => {
      const release = author.release(graph, branch), key = await put(release);
      releases[key] = { game, contentContract }; return { id: key, release };
    }),
    async loadRelease(key) {
      await queue; const { releases } = await read(); rule(Object.hasOwn(releases, key), 'Unknown release');
      const release = await get(key); rule(release.game === game && release.contentContract === contentContract, 'Release contract mismatch');
      validateStoryRelease(release); return release;
    },
  };
  await read(); // Reject incompatible/corrupt repositories during bootstrap, before serving a game.
  return library;
}
