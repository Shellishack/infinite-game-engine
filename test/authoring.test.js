import test from 'node:test';
import assert from 'node:assert/strict';
import { createChunkAuthoring, createStorySession, storyChoices, advanceStory, validateStoryRelease } from '../src/authoring.js';

const options = { game: 'novel', contentContract: 'novel/1', gameplay: { text: 'Story rules' }, validateContent(content) { assert.equal(typeof content.text, 'string'); } };
async function fixture() {
  const author = createChunkAuthoring(options);
  for (const key of ['opening', 'left', 'right', 'ending']) author.defineSlot(key, { intent: key });
  for (const [key, outcomes] of [['opening', ['left', 'right']], ['left', ['finish']], ['right', ['finish']], ['ending', []]]) {
    const proposal = await author.propose(key, { text: key, outcomes }); await author.approve(proposal.revision);
  }
  const graph = { entry: 'opening', nodes: ['opening', 'left', 'right', 'ending'].map(key => ({ id: key, slot: key, terminal: key === 'ending' })), edges: [
    { from: 'opening', to: 'left', choice: 'left', effects: { route: 'left' } },
    { from: 'opening', to: 'right', choice: 'right', requires: { unlocked: true }, effects: { route: 'right' } },
    { from: 'left', to: 'ending', choice: 'finish' }, { from: 'right', to: 'ending', choice: 'finish' },
  ] };
  return { author, graph };
}
test('fixed releases pin revisions; gated branches reconverge and preserve save identity', async () => {
  const { author, graph } = await fixture(); const release = author.release(graph);
  const start = createStorySession(release);
  assert.deepEqual(storyChoices(release, start).map(edge => edge.choice), ['left']);
  assert.throws(() => advanceStory(release, start, 'right'), /unavailable/);
  const left = advanceStory(release, start, 'left');
  assert.equal(advanceStory(release, left, 'finish').node, 'ending');
  assert.equal(start.node, 'opening');
  const right = advanceStory(release, createStorySession(release, { unlocked: true }), 'right');
  assert.equal(advanceStory(release, right, 'finish').facts.route, 'right');
  const revision = await author.propose('opening', { text: 'revised', outcomes: ['left', 'right'] });
  await author.approve(revision.revision);
  assert.equal(release.chunks.opening.content.text, 'opening');
  assert.throws(() => storyChoices(author.release(graph), start), /different release/);
  release.chunks.opening.content.text = 'tampered';
  assert.throws(() => validateStoryRelease(release), /modified/);
});
test('developer forks detect conflicts atomically and resolve exact revisions', async () => {
  const { author } = await fixture(); author.fork('experiment');
  const one = await author.propose('left', { text: 'one', outcomes: ['finish'] });
  const two = await author.propose('left', { text: 'two', outcomes: ['finish'] });
  await author.approve(one.revision); await author.approve(two.revision, 'experiment');
  const before = author.snapshot(); const result = author.merge('experiment');
  assert.equal(result.merged, false); assert.equal(result.conflicts[0].slot, 'left');
  assert.deepEqual(author.snapshot(), before);
  assert.equal(author.merge('experiment', 'main', { left: two.revision }).merged, true);
  const restored = createChunkAuthoring({ ...options, snapshot: JSON.parse(JSON.stringify(author.snapshot())) });
  assert.equal(restored.snapshot().branches.main.selections.left, two.revision);
});
test('generation uses gameplay contract, refinement lineage and preserved fields', async () => {
  const requests = [];
  const author = createChunkAuthoring({ ...options, harness: { capabilities: ['content'], async generate(request) { requests.push(request); return { text: 'new', outcomes: ['finish'] }; } } });
  author.defineSlot('scene', { intent: 'Introduce a rival' });
  const base = await author.propose('scene', { text: 'old', outcomes: ['finish'] });
  const alternatives = await author.generate('scene', { count: 2, parent: base.revision, feedback: 'More tension', preserve: ['outcomes'] });
  assert.equal(alternatives.length, 2); assert.equal(alternatives[0].parent, base.revision);
  assert.deepEqual(requests[0].context.gameplay, options.gameplay);
  assert.equal(requests[1].context.alternatives.length, 1);
  assert.equal(author.snapshot().branches.main.selections.scene, undefined);
  await assert.rejects(author.generate('scene', { parent: base.revision, preserve: ['text'] }), /Preserved field/);
});
test('verification failure cannot approve or select content', async () => {
  const author = createChunkAuthoring({ ...options, verifyCandidate: async () => ({ passed: false }) });
  author.defineSlot('scene', { intent: 'Test' }); const proposal = await author.propose('scene', { text: 'test' });
  await assert.rejects(author.approve(proposal.revision), /verification failed/);
  assert.equal(author.compare('scene')[0].approved, false);
});
test('graph rejects dangling edges, incomplete outcomes, dead ends and implicit cycles', async () => {
  const { author, graph } = await fixture();
  const dangling = structuredClone(graph); dangling.edges[0].to = 'missing';
  assert.throws(() => author.release(dangling), /Dangling/);
  const incomplete = structuredClone(graph); incomplete.edges.pop();
  assert.throws(() => author.release(incomplete), /dead end/);
  const cycle = structuredClone(graph); cycle.edges[2].to = 'opening';
  assert.throws(() => author.release(cycle), /cycle/);
  cycle.edges[2].loop = true; assert.equal(validateStoryRelease(author.release(cycle)), true);
  const closed = structuredClone(cycle); closed.edges[3].to = 'opening'; closed.edges[3].loop = true;
  assert.throws(() => author.release(closed), /Unreachable/);
});
