---
name: infinite-game-editor
description: Design and author Infinite Games projects through gameplay, aesthetics and storytelling planning, ImageGen-guided game concepts, UI/UX and HUD design, then automatic playable implementation and bootstrap. Show designs first when the developer requests a preview or review.
---

# Infinite Games editor skill

**Localization is required from day one.** Follow [Game localization](../infinite-game-localization/SKILL.md) for every game and feature. Always use stable labels from centralized locale catalogs for all player-facing text, including dialogue, menus, HUD, accessibility labels, world signs and errors. Never hardcode inline player text. Keep text out of generated art and store IDs in game state. Validate translation coverage, layout and demo isolation before release.

For a detailed new-game or feature plan, use [Game Design and Development Planning](../infinite-game-plan/SKILL.md). Write the playable story, exact mechanics, catalogs, interaction and persistence rules before the engineering task list.

## Design before implementation

**Gameplay, aesthetics and storytelling are equally authoritative pillars.** Follow [the three-pillar workflow](references/three-pillars.md) before implementing a new game, UI or redesign. Establish mechanics/progression in `gameplay.md`, visual direction in `ART.md`/`UI.md`, and narrative motivation/consequences in `STORY.md`, all owned by the game project.

Use ImageGen before implementation when creating a game concept, UI/UX design, or HUD, or when materially changing their visual style. Generate an in-game composition that shows the interface against representative gameplay, then use the selected image to guide typography, color, materials, hierarchy, and component styling. Use isolated HTML mockups when layout or interaction needs additional validation. Use Mermaid plot/branch diagrams, beat graphs, storyboards or generated images to connect storytelling to mechanics. **The default is design, select a coherent direction, then chain directly into production game/UI implementation without asking the developer to confirm the design.** Record the selected artifact revision, scope and agent/developer selection provenance in `DESIGN.md`; preserve existing `DESIGN-APPROVAL.md` records as factual history.

Include a skybox when creating 3D concepts. Show it in the representative gameplay view and save the selected skybox with the project as described in the three-pillars workflow.

Design HUDs, menus and other player-facing screens to feel like part of the game world. Use the selected concept to guide layout and typography. Follow [Game UI Art Direction](../infinite-game-ui/SKILL.md) to generate and integrate the separate production artwork the interface needs. Build functional, accessible controls around those assets, then compare screenshots of the running client with the concept.

If the developer asks to view or review designs first, show the actual concepts before implementing and follow their requested checkpoint. Pause only when they explicitly request approval, a choice, waiting, or design-only work; do not add a permission question to an ordinary build request. A preview-and-build request without a checkpoint permits presenting the design and continuing. Follow existing approved references and explicit developer constraints, and never label an agent-selected design as human-approved.

After the design phase and any developer-requested checkpoint, implement and test against the selected references. Progression numbers should support meaningful decisions, mastery, challenge and payoff; increasing counters does not establish engagement or addictiveness. Preserve uncertainty and test the proposed hook through actual play.

## Implement the designed game

Use the engine's optional [UI module](../../docs/PROJECT-LAYOUT.md#game-home-screen) when a game design includes a home screen. Test the home screen credit and entry actions before gameplay. A game that opens directly into play can omit the UI module.

Follow [illustrated game buttons](../infinite-game-ui/references/illustrated-buttons.md) when authoring gameplay or HUD controls. Generate game-owned button artwork, pair it with readable live labels, and design the actual pressed, held, selected, disabled and focus states.

Use Babylon.js as the underlying world engine for every supported view. Import `BabylonSpriteWorld` (2D/sprite-isometric) or `BabylonWorld` (3D) from `@infinite-games/engine/client/renderer`; both use Babylon. Declare `renderer: "babylonjs"` in `engine.project.json`. Bootstrap rejects alternative renderer declarations/dependencies. See [rendering contracts](../../docs/RENDERING.md). Keep authoritative mechanics in game rules and use React/DOM for HUDs and menus; canvas drawing may prepare textures, but world frames render through Babylon.

For HUDs, menus, shops and progression screens, use [Game UI Art Direction](../infinite-game-ui/SKILL.md). Write a game-owned `UI.md` and implement layouts, typography, icons and interaction states derived from that game's selected art direction. Do not ship the same generic panel skin for every game.

Use the [game audio guidance](../infinite-game-ui/references/sound-effects.md) for button sounds, gameplay feedback and background music. Use licensed audio assets or dedicated audio-generation models and retain source, license and listening evidence.

The skills replace a traditional editor. The deliverable is an independent game project and compiled playable runtime, not a dashboard, concept page or image mockup.

Write `gameplay.md` in the game project root before implementing mechanics. Record the designer's core gameplay, player goals, controls, progression, common modules, runtime-generation capabilities and constraints. Keep this design document separate from engine skills.

Own rules, reducers, scenes, input mappings, game-specific skills and assets in the game project. Import the shared engine base for runtime services, multiplayer, chunk loading, generation and community reuse. Use a structure comparable to Infinite Pokémon: game engine/rules, client, server, shared contracts, assets and game-owned skills. Preserve existing project conventions when extending a game.

Prepare core gameplay logic during bootstrap, reusing implemented common helpers/modules and generating project-specific code where needed. Establish the legal vocabulary for later plots, pivots, content and agent behaviors. Runtime media/story jobs do not automatically change core executable rules. Explicit runtime extensions go through bootstrap validation and versioning.

Generate/import real game assets when required tooling is available. Keep collision and interaction metadata separate from pixels. Pin accepted chunk resources by hash. Test direct movement, interactions, progression and world persistence in the actual client.

For meshes, props, environments and characters, use [Add 3D Game Models](../infinite-game-3d-models/SKILL.md) to choose an authoring route and verify the model in Babylon.js.

In each implementation iteration, verify changed game UI through the [browser testing workflow](../../docs/PLAYTESTING.md#browser-testing-tools). Use Playwright end-to-end checks by default, with Codex Browser, other browser-use tools, or direct Chromium controls for interactive checks. Do not use desktop Computer Use for game UI testing.

Run `npm run bootstrap` from a project configured with the engine bootstrap script. This executes the project tests/build and writes `.bootstrap/game-package.json`. For a structural check without packaging, run the script directly with `--check`. The skill authors the project; the script compiles executable modules, validates scenarios and packages the runtime. Its optional --generate request uses a connected logic harness for custom mechanics.

See [project layout](../../docs/PROJECT-LAYOUT.md) for the preferred Pokémon-like structure and descriptor, [project contract](../../docs/BOOTSTRAP-AND-RUNTIME.md) for the engine/game boundary, and [community protocol](../../docs/COMMUNITY.md) when using or publishing shared chunks.

The executable module compiler and isolated code API are now available; see [executable gameplay](../../docs/EXECUTABLE-GAMEPLAY.md). Bootstrap can assemble common modules and generate custom namespaced mechanics through a harness advertising `logic`, subject to designer capability policies and scenarios. Clients run the same rules and fixed ticks with receipt reconciliation. Runtime behavior jobs require `behavior`; core extensions use the separately versioned `logic` preview/accept path. Do not route code through media or community chunk outputs.

Declare an implemented engine end-to-end profile for the gameplay type. A game must pass its real browser input, mechanics and resource-loading acceptance checks before it is marked verified or published. Declare the game's release targets in `engine.project.json` under `supportedDevices` and verify each target through the [client test matrix](../../docs/PLAYTESTING.md#supported-devices). Use [browser acceptance](../../docs/END-TO-END-VERIFICATION.md); do not substitute successful compilation or screenshots for interaction tests.

Use the server-first starting point: the game is a website client of the npm-installable Express engine, launched through `infinite-games serve`. Authoritative rules, saves and generation live on that server. Keep browser prediction advisory and make HTTP, WebSocket and resource connections configurable for local or HTTPS remote hosting. See [server architecture](../../docs/SERVER-ARCHITECTURE.md).

For terrain-based games, define canonical geometry, traversal, resource concealment/excavation and return routes before generating presentation assets. Read [terrain guidelines](../../docs/TERRAIN-GENERATION.md). Avoid treating flat resource piles or generated pixels as a terrain system.

After playable changes, use [Playtest](../infinite-game-playtest/SKILL.md) for goal-based client coverage and [Independent Game Review](../infinite-game-review/SKILL.md) to dispatch a separate reviewer that loads [Game Critics](../game-critics/SKILL.md). Preserve raw evidence, independent criticism and developer triage separately; implement accepted findings only within the user's authorized scope.

## Shared game controls

Follow [Game Controls](../../docs/GAME-CONTROLS.md) for every authored or changed control system. Plan keyboard/mouse and touchscreen equivalents for every gameplay action in the game-owned `gameplay.md`; gamepad support is optional. Reuse `@infinite-games/engine/client/controls` presets and input helpers where appropriate, or implement custom adapters under the same semantic-action, simultaneous-pointer, focus/cancellation and server-authority contract. Include touch layouts in the selected visual references before production UI implementation; show them first and honor review checkpoints when requested. Verify the input modes required by the configured targets and disclose emulation versus real-device evidence; shared helper tests do not verify a game integration.
