import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createChunkLibrary } from '../src/chunk-library.js';
import { bootstrapGameEngine } from '../src/engine-bootstrap.js';
import { startEngineServer } from '../src/server-runtime.js';

const validateContent = content => { if (!content.valid) throw Error('Invalid chunk'); };
const settings = { game: 'sample', contentContract: 'sample/1', validateContent };
test('persistent chunk branches and pinned releases survive restart; content objects deduplicate', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-chunks-'));
  try {
    const library = await createChunkLibrary({ ...settings, root });
    await library.defineSlot('scene', { intent: 'Opening' });
    const a = await library.propose('scene', { valid: true, outcomes: [], text: 'original' });
    const b = await library.propose('scene', { valid: true, outcomes: [], text: 'original' });
    assert.equal((await readdir(join(root, 'objects'))).length, 1);
    await library.approve(a.revision); await library.fork('alternate');
    const graph = { entry: 'scene', nodes: [{ id: 'scene', slot: 'scene', terminal: true }], edges: [] };
    const release = await library.publishRelease(graph);
    await library.approve(b.revision, 'alternate');
    const reopened = await createChunkLibrary({ ...settings, root });
    assert.equal((await reopened.loadChunk('scene')).revision, a.revision);
    assert.equal((await reopened.loadChunk('scene', { branch: 'alternate' })).revision, b.revision);
    assert.deepEqual(await reopened.loadRelease(release.id), release.release);
    await assert.rejects(createChunkLibrary({ ...settings, root, game: 'other' }), /contract mismatch/);
    const stored = JSON.parse(await readFile(join(root, 'authoring.json'), 'utf8'));
    assert.equal(stored.document.candidates[a.revision].content, undefined);
    await assert.rejects(reopened.loadRelease('../escape'), /Unknown release/);
    const blob = join(root, 'objects', `${a.hash}.json`); await writeFile(blob, '{"valid":false}');
    await assert.rejects(reopened.loadChunk('scene'), /hash mismatch/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('serialized writes, rejected batches and writer locks preserve committed selections', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-chunk-lock-')); let calls = 0;
  try {
    const library = await createChunkLibrary({ ...settings, root, harness: { capabilities: ['content'], async generate() { return { valid: ++calls === 1 }; } } });
    await Promise.all([library.defineSlot('first', { intent: 'First' }), library.defineSlot('second', { intent: 'Second' })]);
    const before = await library.snapshot();
    await assert.rejects(library.generate('first', { count: 2 }), /Invalid chunk/);
    assert.deepEqual(await library.snapshot(), before);
    await mkdir(join(root, '.writer-lock'));
    await assert.rejects(library.fork('blocked'), /another writer/);
    await rm(join(root, '.writer-lock'), { recursive: true });
    await library.fork('working'); assert.ok((await library.snapshot()).branches.working);
    await assert.rejects(library.loadChunk('first', { revision: '../escape' }), /No approved/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('shared bootstrap loads each games Markdown and skills, invokes harness and reopens content', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-shared-bootstrap-')); const requests = [];
  try {
    for (const game of ['novel', 'defense']) {
      const projectDir = join(root, game);
      await mkdir(join(projectDir, 'skills', game), { recursive: true });
      await writeFile(join(projectDir, 'gameplay.md'), `# ${game}\n` + 'Game-owned rules and bounded chunk generation. '.repeat(5));
      await writeFile(join(projectDir, 'skills', game, 'SKILL.md'), `${game} generation instructions`);
      const definition = { id: game, rulesVersion: 1, skill: 'shared constraints', adapter: { validateChunk: validateContent } };
      const options = { definition, projectDir, harness: { capabilities: ['content'], async generate(request) { requests.push(request); return { valid: true, text: game, outcomes: [] }; } } };
      const engine = await bootstrapGameEngine(options);
      await engine.chunks.defineSlot('opening', { intent: 'Start' });
      const [candidate] = await engine.chunks.generate('opening', { count: 1 }); await engine.chunks.approve(candidate.revision);
      const restarted = await bootstrapGameEngine(options);
      assert.equal((await restarted.chunks.loadChunk('opening')).content.text, game);
      assert.equal(requests.at(-1).context.game, game);
      assert.match(requests.at(-1).skill, new RegExp(`${game} generation instructions`));
      assert.match(requests.at(-1).context.gameplay.text, new RegExp(game));
    }
    const unavailable = await bootstrapGameEngine({ definition: { id: 'novel', rulesVersion: 1, adapter: { validateChunk: validateContent } }, projectDir: join(root, 'novel'), harness: { capabilities: [], generate: async () => null } });
    assert.equal(unavailable.chunks.capabilities.generation, false);
    await assert.rejects(unavailable.chunks.generate('opening'), /No content harness/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('engine server boots the shared library and returns its usable Node API', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-server-chunks-')); let running;
  try {
    await mkdir(join(root, 'game')); await mkdir(join(root, 'skills', 'sample'), { recursive: true });
    await writeFile(join(root, 'package.json'), '{"type":"module"}');
    await writeFile(join(root, 'gameplay.md'), '# Sample\n' + 'Keep chunk loading in the shared engine. '.repeat(5));
    await writeFile(join(root, 'skills', 'sample', 'SKILL.md'), 'Generate bounded chunks.');
    await writeFile(join(root, 'game', 'definition.js'), `export const definition = { id: 'sample', rulesVersion: 1, skill: 'rules', adapter: { validateChunk(c) { if (!c.valid) throw Error('Invalid chunk'); } } };`);
    running = await startEngineServer({ projectDir: root, port: 0, libraryRoot: join(root, 'community'), harness: { capabilities: ['content'], generate: async () => ({ valid: true }) } });
    const response = await fetch(`http://127.0.0.1:${running.address.port}/healthz`);
    assert.equal((await response.json()).game, 'sample');
    await running.chunks.defineSlot('opening', { intent: 'Start' });
    const [proposal] = await running.chunks.generate('opening', { count: 1 });
    await running.chunks.approve(proposal.revision);
    assert.equal((await running.chunks.loadChunk('opening')).content.valid, true);
    assert.ok(await readFile(join(root, '.data', 'chunks', 'authoring.json')));
  } finally { await running?.service.close(); await rm(root, { recursive: true, force: true }); }
});
