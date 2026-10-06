# Chunk authoring and story branching

The server-side `@infinite-games/engine/authoring` API proposes alternatives for bounded chunks, refines candidates, selects approved revisions on developer branches, and compiles fixed story releases. The persistent Node.js `chunks` library and shared bootstrap wrap it for game integration; see [shared chunk library](SHARED-CHUNK-LIBRARY.md). A visual editor is not included.

## Two kinds of branches

Developer branches select alternative revisions for progression slots. Forking copies selections; merging into the direct parent uses a three-way comparison. Conflicting selections require explicit revision choices. A failed merge changes nothing. Revisions stay immutable; refinement creates a new candidate with a parent reference.

Player branches are graph edges between story nodes. Choices are unique within a node. Paths may reconverge without merging developer revisions. Every outcome of a nonterminal chunk must have a connection. Terminal nodes have no outgoing edges. Unreachable nodes, dangling edges, unintended cycles, and nodes without a structural path to an ending are rejected. Mark intentional cycle edges with `loop: true`.

Use Git for source code, gameplay specifications, JSON authoring snapshots and release manifests. Git is optional for authoring operations and unnecessary during play. Git branches do not represent player choices. Commit snapshots and releases alongside the game that owns their content; resolve content conflicts through authoring selections rather than blindly merging generated JSON.

## Example

```js
import { createChunkAuthoring, createStorySession, advanceStory } from '@infinite-games/engine/authoring';

const author = createChunkAuthoring({
  game: definition.id,
  gameplay: definition.gameplay,
  contentContract: definition.contentContract,
  skill: definition.skill,
  harness, // existing provider-neutral generate({ skill, context, signal }) bridge
  validateContent: (content) => definition.adapter.validate(content, entryWorld),
  verifyCandidate: async candidate => acceptanceCheck(candidate),
});
author.defineSlot('opening', { intent: 'Introduce the rival', constraints: ['Keep the rival alive'] });
const candidates = await author.generate('opening', { count: 3 });
// Inspect author.compare('opening') and playtest before selecting.
await author.approve(candidates[0].revision);
author.fork('alternate-opening');
const refined = await author.generate('opening', {
  count: 1, parent: candidates[0].revision,
  feedback: 'Make the rival more sympathetic', preserve: ['outcomes'],
});
await author.approve(refined[0].revision, 'alternate-opening');
const merge = author.merge('alternate-opening');
// Persist JSON.stringify(author.snapshot()); restore with the snapshot option.
```

Call `release({ entry, nodes, edges })` after approving every referenced slot. Each node has `{ id, slot, terminal? }`; each edge has `{ from, to, choice, requires?, effects?, loop? }`. Chunk content declares `outcomes: ['choice-id', ...]`. Scalar fact maps gate choices and apply consequences. Distinct story nodes may use the same slot revision. Release chunks pin exact content and hashes, independent of later authoring edits.

`createStorySession(release, initialFacts)` creates traversal state. `storyChoices` lists available edges; `advanceStory` returns new state without mutating the previous save. Call these inside the gameplay adapter's authoritative serialized action flow, then persist the returned state using existing engine saves. Save identity is bound to the whole release: changed releases require an explicit game-owned migration. Never trust a client-supplied story state as authoritative.

Bootstrap and community content enter through `propose(slot, content, { source })` and the same game validator. Live alternatives enter through `generate`. Nothing is published to a playable world by this API. Approval repeats content validation and runs the configured verification callback; existing bootstrap/publication fingerprint gates remain required. Caller-owned persistence must serialize authoring mutations on the server. Snapshots are trusted project artifacts, not community-import or player-save formats; credentials and live player state do not belong in them.

## Limits and follow-on work

This first implementation produces fixed releases. Hybrid/live gaps, a visual comparison editor, HTTP authorization endpoints, automated narrative continuity assessment, and cross-version save migrations remain future work. Structural ending checks cannot prove that fact gates are satisfiable or that a story is enjoyable. Game validators and active playtests must check those properties. Preserved fields are exact top-level content fields; arbitrary executable content is never evaluated by this module. Partial generation failures retain earlier valid alternatives in the snapshot for inspection.
