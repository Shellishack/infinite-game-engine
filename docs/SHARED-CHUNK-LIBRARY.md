# Shared Node.js bootstrap and chunk library

Revision comparison, consolidation, player selections and portable sharing are documented in [chunk versioning](CHUNK-VERSIONING.md).

Games initialize the shared engine using executable Node.js APIs. Markdown and agent skills describe what to generate; they do not implement loading, persistence, branching, validation or release management.

```js
import { bootstrapGameEngine } from '@infinite-games/engine/engine-bootstrap';
import { definition } from './game/definition.js';

const engine = await bootstrapGameEngine({
  definition,
  projectDir: import.meta.dirname,
  harness: myConnectedHarness,
  validateContent: (content, context) => validateGameChunk(content, context),
  verifyCandidate: candidate => runConfiguredAcceptance(candidate),
});
const { chunks } = engine;
// Define once; subsequent boots reopen the existing library.
if (!(await chunks.snapshot()).slots.opening) {
  await chunks.defineSlot('opening', { intent: 'Introduce the first challenge' });
}
const alternatives = await chunks.generate('opening', { count: 3 });
await chunks.approve(alternatives[0].revision);
await chunks.fork('alternate-opening');
const [refined] = await chunks.generate('opening', {
  count: 1, parent: alternatives[0].revision, feedback: 'Raise the stakes',
});
await chunks.approve(refined.revision, 'alternate-opening');
const selected = await chunks.loadChunk('opening', { branch: 'alternate-opening' });
// Pass selected.content to game-owned resource/loading code.
```

`bootstrapGameEngine` loads `gameplay.md`, the game-owned generation skill and verified bootstrap package through the existing project loader. It connects the supplied harness, host process harness, or configured model harness. Generation availability is reported in `chunks.capabilities.generation`; no API can generate without a functional content harness. Provider credentials remain in the server process and are never saved in library objects.

The default `infinite-games serve` path uses this same bootstrap. Its programmatic `startEngineServer` result includes `chunks` alongside `service`, `address`, and `definition`. This change adds a local server library, not new HTTP endpoints or changes to playable world publication. Games may also import `createChunkLibrary` from `@infinite-games/engine/chunks` when project loading is handled elsewhere.

## Validation and chunk sources

Provide `validateContent`, implement `definition.adapter.validateChunk(content, context)`, or supply an entry `validationWorld` for the existing adapter validator. Without one of these authoring validation contexts, proposals fail explicitly. Validators run on proposals, approvals and approved chunk loads. `verifyCandidate`, if supplied, must return `{ passed: true }` before approval. Existing engine publication/bootstrap acceptance gates remain mandatory when installing content into a playable game.

For configured bootstrap chunks, call `chunks.propose(slot, definition.bootstrapCandidates[target], { source: 'bootstrap' })`. For community content, resolve a package through the existing community compatibility and import validation path first, then propose its validated content with `{ source: 'community' }`. `chunks.generate` uses live harness generation. All three sources share the same candidate lifecycle; resolving community packages is not replaced by raw JSON imports.

## Storage and restart

Each project defaults to `.data/chunks/`. `authoring.json` stores slot definitions, revision metadata and branch selections. `objects/<sha256>.json` stores immutable deduplicated chunk content and pinned story releases. Object hashes are checked on loading; a mismatched game/content contract or corrupt object prevents reopening. Failed operations leave the committed manifest unchanged. Objects written before a failed manifest commit may remain unreferenced; automatic garbage collection is not implemented.

Writes are serialized per library instance. A filesystem writer lock prevents concurrent instances/processes from overwriting branch selections; a competing writer fails with a retryable error. Objects and manifests are written through temporary files and renamed. A host crash can leave `.writer-lock`; remove that directory only after confirming no writer remains active. This is a local single-writer repository, not a distributed database. Use a dedicated root for each game. Back up or commit the whole library, including objects, if tracking authored content with Git.

`publishRelease(graph, branch)` persists a fixed approved story release and returns its content hash id. `loadRelease(id)` reloads that exact release. The story graph and traversal API are documented in [chunk authoring](CHUNK-AUTHORING.md). Loading a chunk or release never automatically publishes it into a world; the game's authoritative adapter owns installation and player saves.
