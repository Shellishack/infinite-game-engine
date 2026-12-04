import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createChunkLibrary } from '../src/chunk-library.js';
import { createPlayerChunkLibrary } from '../src/player-chunks.js';
import { packageId } from '../src/community-store.js';
import { mergeChunkContent } from '../src/chunk-versions.js';

const settings = { game: 'novel', rulesVersion: 2, gameplay: { hash: 'a'.repeat(64) }, contentContract: 'novel/2', validateContent(content) { if (content.reward < 0) throw Error('Invalid reward'); } };
const metadata = { title: 'Village opening', description: 'Reusable opening', author: 'Designer', license: 'CC-BY-4.0', tags: ['story'] };
test('arrays require explicit resolution; deletions survive consolidation', () => {
  const base = { outcomes: ['next'], obsolete: 'old', text: 'base' };
  const left = { outcomes: ['left'], text: 'base' };
  const right = { ...base, outcomes: ['right'], text: 'new' };
  assert.equal(mergeChunkContent(base, left, right).conflicts[0].path, '/outcomes');
  const merged = mergeChunkContent(base, left, right, { '/outcomes': 'right' });
  assert.deepEqual(merged.content, { outcomes: ['right'], text: 'new' });
});
async function fixture(root) {
  const library = await createChunkLibrary({ ...settings, root });
  await library.defineSlot('opening', { intent: 'Introduce the village' });
  const base = await library.propose('opening', { text: 'original', reward: 1, requirements: { level: 1 }, outcomes: ['next'] });
  await library.approve(base.revision); return { library, base };
}
test('semantic consolidation merges independent changes, preserves multi-parent ancestry and requires conflict resolution', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-versioning-'));
  try {
    const { library, base } = await fixture(root);
    const left = await library.propose('opening', { ...base.content, text: 'left', requirements: { level: 2 } }, { parent: base.revision });
    const right = await library.propose('opening', { ...base.content, reward: 3 }, { parent: base.revision });
    const merged = await library.consolidate(left.revision, right.revision);
    assert.equal(merged.candidate.content.text, 'left'); assert.equal(merged.candidate.content.reward, 3);
    assert.deepEqual(merged.candidate.parents, [left.revision, right.revision]); assert.equal(merged.candidate.approved, false);
    assert.deepEqual((await library.diff(base.revision, left.revision)).map(item => item.path), ['/requirements/level', '/text']);
    const conflict = await library.propose('opening', { ...base.content, text: 'right' }, { parent: base.revision });
    const before = await library.snapshot();
    const rejected = await library.consolidate(left.revision, conflict.revision);
    assert.equal(rejected.merged, false); assert.equal(rejected.conflicts[0].path, '/text'); assert.deepEqual(await library.snapshot(), before);
    const resolved = await library.consolidate(left.revision, conflict.revision, { resolutions: { '/text': 'right' } });
    assert.equal(resolved.candidate.content.text, 'right'); assert.equal(resolved.candidate.content.requirements.level, 2);
    await library.approve(resolved.candidate.revision);
    await library.select('opening', base.revision); assert.equal((await library.loadChunk('opening')).revision, base.revision);
    const reopened = await createChunkLibrary({ ...settings, root });
    assert.deepEqual((await reopened.snapshot()).candidates[merged.candidate.revision].parents, [left.revision, right.revision]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('consolidated content is revalidated and unrelated revisions cannot invent a merge base', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-merge-validation-')); let reject = false;
  try {
    const library = await createChunkLibrary({ ...settings, root, validateContent(content) { if (reject && content.text === 'left' && content.reward === 4) throw Error('Combination forbidden'); } });
    await library.defineSlot('scene', { intent: 'Test' });
    const base = await library.propose('scene', { text: 'base', reward: 1 });
    const left = await library.propose('scene', { text: 'left', reward: 1 }, { parent: base.revision });
    const right = await library.propose('scene', { text: 'base', reward: 4 }, { parent: base.revision });
    reject = true; const before = await library.snapshot();
    await assert.rejects(library.consolidate(left.revision, right.revision), /Combination forbidden/); assert.deepEqual(await library.snapshot(), before);
    const unrelated = await library.propose('scene', { text: 'other', reward: 1 });
    await assert.rejects(library.consolidate(left.revision, unrelated.revision), /explicit common base/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('players choose and persist approved alternatives without editing developer branches or other players saves', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-player-selections-'));
  try {
    const { library, base } = await fixture(root);
    const draft = await library.propose('opening', { ...base.content, text: 'draft' });
    const player = library.forPlayer('player-one');
    assert.equal((await player.options('opening')).length, 1);
    await assert.rejects(player.save('favorite', { opening: draft.revision }), /approved/);
    await player.save('favorite', { opening: base.revision });
    assert.equal((await player.load('favorite')).chunks.opening.revision, base.revision);
    const other = createPlayerChunkLibrary(library, { owner: 'player-two' });
    assert.deepEqual(await other.list(), []); await assert.rejects(other.load('favorite'), /not found/);
    const reopened = createPlayerChunkLibrary(await createChunkLibrary({ ...settings, root }), { owner: 'player-one' });
    assert.equal((await reopened.list())[0].name, 'favorite');
    assert.equal((await library.snapshot()).branches.main.selections.opening, base.revision);
    assert.equal(player.approve, undefined); assert.equal(player.fork, undefined);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('portable selections import as locally validated drafts; tampering, secrets and incompatible games fail atomically', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-shared-selections-'));
  try {
    const { library, base } = await fixture(join(root, 'sender'));
    await library.saveSelection('favorite', { owner: 'player', selections: { opening: base.revision } });
    const bundle = await library.exportSelection('favorite', { owner: 'player', metadata });
    assert.equal(JSON.stringify(bundle).includes('"owner"'), false); assert.equal(JSON.stringify(bundle).includes(base.revision), false);
    const receiver = await createChunkLibrary({ ...settings, root: join(root, 'recipient') });
    const imported = await receiver.importSelection(JSON.parse(JSON.stringify(bundle)), { branch: 'friend' });
    const candidate = (await receiver.compare('opening'))[0]; assert.equal(candidate.source, 'community'); assert.equal(candidate.approved, false);
    await assert.rejects(receiver.loadChunk('opening', { revision: imported.revisions.opening }), /approved/);
    await receiver.approve(candidate.revision, 'friend'); assert.equal((await receiver.loadChunk('opening', { branch: 'friend' })).content.text, 'original');
    const before = await receiver.snapshot();
    const tampered = structuredClone(bundle); tampered.payload.chunks[0].package.payload.content.text = 'tampered';
    await assert.rejects(receiver.importSelection(tampered, { branch: 'tampered' }), /integrity/);
    const privateBundle = structuredClone(bundle); const member = privateBundle.payload.chunks[0].package; member.payload.content.token = 'private'; member.id = packageId(member.payload); privateBundle.id = packageId(privateBundle.payload);
    await assert.rejects(receiver.importSelection(privateBundle, { branch: 'private' }), /private state/);
    assert.deepEqual(await receiver.snapshot(), before);
    const incompatible = await createChunkLibrary({ ...settings, game: 'other', root: join(root, 'other') });
    await assert.rejects(incompatible.importSelection(bundle, { branch: 'wrong' }), /compatibility/);
    const rejects = await createChunkLibrary({ ...settings, root: join(root, 'rejects'), validateContent() { throw Error('Recipient rejected'); } });
    await assert.rejects(rejects.importSelection(bundle, { branch: 'rejected' }), /Recipient rejected/);
    assert.deepEqual((await rejects.snapshot()).candidates, {}); assert.equal((await rejects.snapshot()).branches.rejected, undefined);
  } finally { await rm(root, { recursive: true, force: true }); }
});
