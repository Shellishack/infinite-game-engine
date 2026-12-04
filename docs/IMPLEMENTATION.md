# Shared games implementation

## Delivered foundation

- Legacy API preserved; new co-op API is exported through `@infinite-games/engine/server`.
- SQLite authoritative worlds with transactional actions, receipts, four-player sessions, reconnect tokens, and fixed ticks while players are online.
- Independent gameplay projects with authored progression loops and project-owned generation schemas.
- Babylon.js flat/isometric orthographic and perspective 3D presentations driven by one saved spatial state. The shared sprite authoring surface prepares textures and uses Babylon meshes, cameras and render loops; no Phaser runtime is required.
- Separate view mode and generation style; immutable chunk packs, preview acceptance, rollback, validated resources and explicit harness availability.
- Engine editor/runtime/community skills are separate from game-owned generation skills. Root `gameplay.md` supplies the design contract; `npm run bootstrap` verifies and builds each new game and pins its design, rules, and client sources.
- Community chunk packages provide a third content source: validated local/LAN or configured remote libraries, immutable downloads, per-game caching, reviewed publishing, and imports that preserve progress. Compatible content preparation tries bootstrap candidates and opted-in community reuse before the harness. New regions receive collision-aware travel entrances.

- Client-owned game definitions now execute locally using the same shared reducers/fixed ticks as host authority, with action receipt reconciliation and standalone runtime APIs.
- Bootstrap assembles common executable modules and can generate custom logic through an advertised harness capability. Isolated code jobs provide per-agent intentions and explicit versioned module extensions with validation, migration, previews and rollback. See [executable gameplay](EXECUTABLE-GAMEPLAY.md).

## Current limits

The former dashboard clients have been replaced with full-screen, asset-backed game clients owned by each project. Homestead has directional character animation and direct farming interactions. Automation is a side-view game with gravity, jumping, mining and in-world construction. Zombie Survival has a following 3D camera, animated GLB characters, textured streets/buildings, pathfinding, looting and combat. Automation uses continuous horizontal velocity and swept machine collisions with gravity and platform landing. Homestead and Zombie Survival still use discrete movement with client interpolation; there is no unrestricted continuous 3D physics.

Eight original PNG atlases were generated with the built-in image tool. Models and audio are authored procedural assets exported to GLB and WAV. See [asset pipeline and generation briefs](ASSET-GENERATION.md). No live 3D AI-generation provider is included. Chunk publication happens between server actions; there is no progressive download or per-client preload acknowledgement yet.

The generation queue supports explicit preparation, deduplication and concurrency. Demand-driven prefetch is available as a host opt-in when players reach the last prepared region. Generalized gameplay-module composition, production media authoring and advanced animation retargeting, portable saves, and host setup packaging remain future milestones. New-project gameplay code imports only the shared core helper API; it never selects providers.

## Gameplay content delivered

Automation: three regions, twelve machine definitions, four research steps and an infrastructure finale. Homestead: farm/village/trail, twelve crops, six residents, three livestock species, four seasons, four projects, cottage and tool upgrades. Zombie Survival: refuge and three district families, six archetypes, three chapters, clinic interiors, daily survivor requests, refuge upgrades, three rescues, downing/revival/death caches, and regional recovery finale.

## Verification

Run `npm test` in engine and each new game. Run `npm run build` in each game. With the three servers running, `npm run test:browser` in engine plays the actual clients using keyboard input and checks authoritative state changes: planting/watering/sleep/harvest, held movement/jump/landing/mining/construction, and district travel/looting/combat. Engine tests cover persisted co-op state, contested inventory, reconnects, duplicate actions, token redaction, stale jobs, pack pinning, preview/rollback and malformed media.

The implementation adapts architectural patterns observed in Pokémon without copying its code or assets. Its separate repository and release flow are untouched.



Verified locally: engine/game simulation suites, legacy Novel and Tower Defense suites, all three production client builds, repeated renderer switching, browser control interactions, same-world reconnect, desktop/mobile layouts, guest permissions, and website catalog filters. Live paid generation providers were not exercised; the process bridge is tested with deterministic fixtures.
