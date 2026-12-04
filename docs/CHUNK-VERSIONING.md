# Chunk versioning, saved selections and sharing

The shared Node.js library implements version management independently of Git. Immutable content objects are deduplicated; candidate revisions track parents; branch heads reference revisions. Forking does not duplicate content. Use Git to back up the repository or collaborate on source code.

## Compare, consolidate and select

```js
const changes = await chunks.diff(leftRevision, rightRevision);
// JSON Pointer paths: /requirements/level, /outcomes, /assets/backdrop.
let result = await chunks.consolidate(leftRevision, rightRevision);
if (!result.merged) {
  // Show conflicts, then pass the developer's explicit choices.
  result = await chunks.consolidate(leftRevision, rightRevision, {
    resolutions: { '/text': 'left', '/outcomes': 'right' },
  });
}
if (result.merged) await chunks.approve(result.candidate.revision, 'main');
await chunks.select('opening', earlierApprovedRevision, 'main');
```

Consolidation finds a unique nearest common ancestor or requires an explicit common `base`. Independent object-field edits merge; overlapping edits require a `base`, `left`, or `right` choice. Arrays are atomic, including outcomes and asset lists. Deletions are preserved. Conflicts and failed validation create no committed candidate. This is a structural content merge: prose quality and narrative dependencies still require game validators and playtesting. Story releases continue to validate outcome connections and graph structure.

Developer branch `merge` consolidates revision selections; `consolidate` merges actual content. Consolidated candidates remain drafts until explicitly approved. History is visible through `snapshot().candidates`, including `parent`, merge `parents`, and `mergeBase`.

## Developer checkpoints and player choices

```js
await chunks.saveSelection('before-rewrite', { owner: developerId, branch: 'main' });
await chunks.restoreSelection('before-rewrite', { owner: developerId, branch: 'main' });

// Trusted server code supplies the authenticated owner.
const playerChunks = chunks.forPlayer(authenticatedPlayerId);
const alternatives = await playerChunks.options('opening');
await playerChunks.save('my-world', { opening: alternatives[0].revision });
const saved = await playerChunks.load('my-world');
const names = await playerChunks.list();
```

Player options include approved revisions only. Saves persist exact selections across restarts and leave developer branches unchanged. Loading revalidates content. The player facade has no approval, developer fork, merge or arbitrary-owner access. Selections contain content references, not live inventory or world progress. Player progression remains in the existing authoritative save system.

These are trusted server APIs, not authentication middleware. Never derive the owner from unverified request JSON. Games decide which approved alternatives to expose and how selections affect play. Existing game UIs are not changed by these APIs.

## Portable sharing

```js
const bundle = await playerChunks.share('my-world', {
  title: 'My village story', description: 'Reusable selected chunks',
  author: 'Creator', license: 'CC-BY-4.0', tags: ['story'],
});
// Transfer JSON.stringify(bundle) as a file or through the host's sharing UI.
const imported = await recipientChunks.importSelection(bundle, { branch: 'from-friend' });
for (const revision of Object.values(imported.revisions)) {
  await recipientChunks.approve(revision, imported.branch);
}
```

The envelope is `infinite-games-chunk-selection` version 1 with a canonical content hash. Each member is a standard `infinite-games-chunk` community package and may be published separately through the existing community store. Export requires approved content, a valid gameplay hash, author, and reuse license. No automatic upload occurs.

Packages omit owner IDs, local revision UUIDs, developer snapshots and live player state. Existing community validation rejects private/executable fields and oversized content. Collection validation checks integrity, duplicate slots and uniform metadata. Recipient game id, rules version and content contract must match. All recipient validators run before import commits; rejection leaves no partial branch or candidates. Existing recipient slot contracts govern content. Missing slots get generic import intents, rather than importing a sender's authoring constraints.

Imports receive new local draft revisions; sender approval never bypasses recipient approval or acceptance checks. Ancestry and owner identities are not transferred. This first format carries content only: external assets are not packed or fetched. Share media bytes through the existing validated community asset workflow. A selection is not a complete game or story graph; pinned story releases define fixed progression.
