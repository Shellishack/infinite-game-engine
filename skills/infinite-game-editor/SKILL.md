---
name: infinite-game-editor
description: Create or edit an Infinite Games game project from a designer prompt, including gameplay.md, actual playable client, game rules, generated art, and a validated bootstrap package. Use for game authoring rather than ordinary runtime content requests.
---

# Infinite Games editor skill

For a detailed new-game or feature plan, use [Game Design and Development Planning](../infinite-game-plan/SKILL.md). Write the playable story, exact mechanics, catalogs, interaction and persistence rules before the engineering task list.

The skills replace a traditional editor. The deliverable is an independent game project and compiled playable runtime, not a dashboard, concept page or image mockup.

Write `gameplay.md` in the game project root before implementing mechanics. Record the designer's core gameplay, player goals, controls, progression, common modules, runtime-generation capabilities and constraints. Keep this design document separate from engine skills.

Own rules, reducers, scenes, input mappings, game-specific skills and assets in the game project. Import the shared engine base for runtime services, multiplayer, chunk loading, generation and community reuse. Use a structure comparable to Infinite Pokémon: game engine/rules, client, server, shared contracts, assets and game-owned skills. Preserve existing project conventions when extending a game.

Prepare core gameplay logic during bootstrap, reusing implemented common helpers/modules and generating project-specific code where needed. Establish the legal vocabulary for later plots, pivots, content and agent behaviors. Runtime media/story jobs do not automatically change core executable rules. Explicit runtime extensions go through bootstrap validation and versioning.

Generate/import real game assets when required tooling is available. Keep collision and interaction metadata separate from pixels. Pin accepted chunk resources by hash. Test direct movement, interactions, progression and world persistence in the actual client.

Run `npm run bootstrap` from a project configured with the engine bootstrap script. This executes the project tests/build and writes `.bootstrap/game-package.json`. For a structural check without packaging, run the script directly with `--check`. The skill authors the project; the script compiles executable modules, validates scenarios and packages the runtime. Its optional --generate request uses a connected logic harness for custom mechanics.

See [project layout](../../docs/PROJECT-LAYOUT.md) for the preferred Pokémon-like structure and descriptor, [project contract](../../docs/BOOTSTRAP-AND-RUNTIME.md) for the engine/game boundary, and [community protocol](../../docs/COMMUNITY.md) when using or publishing shared chunks.

The executable module compiler and isolated code API are now available; see [executable gameplay](../../docs/EXECUTABLE-GAMEPLAY.md). Bootstrap can assemble common modules and generate custom namespaced mechanics through a harness advertising `logic`, subject to designer capability policies and scenarios. Clients run the same rules and fixed ticks with receipt reconciliation. Runtime behavior jobs require `behavior`; core extensions use the separately versioned `logic` preview/accept path. Do not route code through media or community chunk outputs.

Declare an implemented engine end-to-end profile for the gameplay type. A game must pass its real browser input, mechanics and resource-loading acceptance checks before it is marked verified or published. Use [browser acceptance](../../docs/END-TO-END-VERIFICATION.md); do not substitute successful compilation or screenshots for interaction tests.

Use the server-first starting point: the game is a website client of the npm-installable Express engine, launched through `infinite-games serve`. Authoritative rules, saves and generation live on that server. Keep browser prediction advisory and make HTTP, WebSocket and resource connections configurable for local or HTTPS remote hosting. See [server architecture](../../docs/SERVER-ARCHITECTURE.md).

For terrain-based games, define canonical geometry, traversal, resource concealment/excavation and return routes before generating presentation assets. Read [terrain guidelines](../../docs/TERRAIN-GENERATION.md). Avoid treating flat resource piles or generated pixels as a terrain system.

After playable changes, use [Playtest](../infinite-game-playtest/SKILL.md) for goal-based client coverage and [Independent Game Review](../infinite-game-review/SKILL.md) to dispatch a separate reviewer that loads [Game Critics](../game-critics/SKILL.md). Preserve raw evidence, independent criticism and developer triage separately; implement accepted findings only within the user's authorized scope.

## Shared game controls

Follow [Game Controls](../../docs/GAME-CONTROLS.md) for every authored or changed control system. Plan keyboard/mouse and touchscreen equivalents for every gameplay action in the game-owned `gameplay.md`; gamepad support is optional. Reuse `@infinite-games/engine/client/controls` presets and input helpers where appropriate, or implement custom adapters under the same semantic-action, simultaneous-pointer, focus/cancellation and server-authority contract. Include touch layouts in approved visual references before production UI implementation. Verify both input modes and disclose emulation versus real-device evidence; shared helper tests do not verify a game integration.
