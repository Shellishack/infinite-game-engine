# Infinite Games engine

Native packaging: `infinite-games package init|doctor|build --target android|electron` prepares reusable Capacitor APK/AAB and Electron installer builds. Android includes local authority and durable offline saves; generation connects to an engine server. See [configuration, signing and verification](docs/PACKAGING.md), [Android build skill](skills/infinite-game-build-capacitor/SKILL.md) and [desktop build skill](skills/infinite-game-build-electron/SKILL.md). Native device testing and public desktop signing are reported separately from compilation.

Editing starts with three equally authoritative pillars: **gameplay/mechanics, aesthetics/art direction and storytelling**. Prepare visual concepts or HTML design studies and align the narrative/progression before implementation. By default, select a coherent visual direction and continue directly into game/UI implementation. Show designs first when the developer requests a preview or review, and honor any explicit approval, selection, waiting or design-only checkpoint. See [the editor workflow](skills/infinite-game-editor/references/three-pillars.md); engine skills carry this opt-in review policy into generated projects.

**Babylon.js is the underlying world engine for all 2D, 2.5D and 3D views.** Use `@infinite-games/engine/client/renderer` for orthographic sprite and perspective world adapters. Bootstrap validates the Babylon-only backend; see [rendering contracts](docs/RENDERING.md). Game rules, server authority, generation and multiplayer remain in the shared runtime; React supplies HUDs and menus.

[Game UI Art Direction](skills/infinite-game-ui/SKILL.md) guides theme-specific HUDs, menus, shops and upgrade screens during game authoring. It derives a game-owned `UI.md` and client styling from selected references. This packaged skill is linked from editor/engine entry points; it does not automatically install globally or generate arbitrary UI code at runtime.

Headless art import: `convert-unity-assets` and `convert-unreal-assets` accept local assets or direct download URLs and prepare GLBs for the engine’s Babylon.js clients. See [conversion setup and limits](docs/ASSET-CONVERSION.md), [Unity skill](skills/convert-unity-assets/SKILL.md) and [Unreal skill](skills/convert-unreal-assets/SKILL.md). Native Unreal export requires a matching installed engine; Unity packages support source-model extraction rather than prefab reconstruction.

Android publishing uses the shared Node.js command `infinite-games publish play <signed.aab> --package <application-id> --track internal --version-code <number>`. Set `GOOGLE_APPLICATION_CREDENTIALS` to a Play-authorized service account key file outside the repository. The command uploads, validates, commits, and verifies the requested track. Pass `--name` and `--notes` for release details. Select production explicitly for public releases. Google Play's review and managed publishing settings apply.

Standalone offline web games can also build App Store-signed iOS IPAs on a macOS host with Xcode 26+ using the shared Node.js `@infinite-games/engine/ios-packaging` module. The `@infinite-games/engine/apple-signing` module provisions the bundle ID, distribution certificate and profile with an authorized App Store Connect team key. Store all signing materials outside Git and use protected CI secrets. The iOS packager exports a local IPA for testing or future submission.

The engine includes skills for editing/bootstrap, runtime preparation, community reuse and evidence-based playtesting in `skills/`. Each game project owns `gameplay.md`; the project loader includes that design contract in generation context. Run a configured game's `npm run bootstrap` to test, build and write its package manifest. See [project layout](docs/PROJECT-LAYOUT.md).

Promote a playable game with [store listing covers and screenshot galleries](skills/infinite-game-promotion-store/SKILL.md), [organic posts and outreach](skills/infinite-game-promotion-posts/SKILL.md), [short gameplay videos](skills/infinite-game-promotion-shorts/SKILL.md), and [paid acquisition campaigns](skills/infinite-game-promotion-ads/SKILL.md).

[Playtest](skills/infinite-game-playtest/SKILL.md) runs goal-based game coverage with no session deadline. [Independent Game Review](skills/infinite-game-review/SKILL.md) dispatches three concurrent sub-agents that load [Game Critics](skills/game-critics/SKILL.md), independently play the same build in isolated worlds, and each deliver a report with screenshots and prioritized criticism. The skills include short publisher-informed examples, a report template and a validator for individual reports and concurrent panels. They ship inside the npm package's existing `skills/` files entry; UI metadata does not itself start an agent. The invoking host must expose delegation tools. These repository skills are not automatically installed into a user's global skill catalog.

The embedded community library is the third chunk source alongside bootstrap content and live generation. Open a game’s Menu → Community library or `/community`; run `npm run community` here for a standalone local/LAN depot. It supports reviewed export/publication, immutable downloads/cache, compatibility validation and imports that preserve progression. See [community protocol](docs/COMMUNITY.md). Public hosted accounts/moderation are not provisioned.

The new [`./composition` API](game-composition-plan.md) registers separate gameplay modules and spatial style profiles. A versioned manifest combines them through explicit integration contracts; the engine checks capabilities and ownership before creating a world, dispatches namespaced actions/events, and pins the composition in saves. Existing game projects still use their authored adapters and camera views; composition is proven in engine tests but has not been wired into those playable clients.

Shared Node.js package for small playable Infinite Games prototypes. It provides prompt-seeded run creation, serialized actions, skill-guided content requests, adapter validation, procedural fallback, persistent JSON saves, optional OpenRouter generation, optional Jev decisions, and a local HTTP server.

Run `npm install` and `npm test` here. The legacy adapter API remains supported. New Automation, Homestead, and Zombie Survival projects use the `./core`, `./server`, `./client`, and `./harness` entry points for authoritative four-player co-op, SQLite saves, fixed ticks, resource loading, and chunk asset previews/rollback. See [implementation status](docs/IMPLEMENTATION.md) and [host harness protocol](docs/HARNESS.md) for capabilities and current limits. No subscription service is implemented.

Environment for optional model use:

```sh
OPENROUTER_API_KEY=...
INFINITE_GENERATION_MODEL=your-supported-model-id
INFINITE_JEV_ENABLED=1
INFINITE_JEV_MODEL=typesafe/jev-1.13
```

The first two enable generative scene or wave proposals. Jev is opt-in and only runs at adapter decision points. No credentials are sent to browser clients.

The provider calls use OpenRouter's [chat completions](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request) and [Jev Decisions API](https://openrouter.ai/blog/tutorials/how-to-use-jev/). Tests mock these interfaces; a live provider call requires an account key and a configured compatible generation model.

## Executable game runtime

The three new clients now execute their project-owned rules through the shared client runtime with fixed ticks, prediction and authoritative receipt reconciliation. Bootstrap compiles/assembles reusable or harness-generated modules and validates designer scenarios on both client and host. Isolated agent code and versioned rule-module extensions have separate staged publication APIs. See [executable gameplay](docs/EXECUTABLE-GAMEPLAY.md) for configuration, the bounded code language and SDK, browser checks, and extension limits.

## Server-first runtime and npm CLI

The engine is now an npm-installable Node/Express server. Run `infinite-games serve --project <game-folder>` to load a trusted game package and serve its authoritative runtime and optional website. Browser clients can select a separate local/LAN/HTTPS engine endpoint; simulation, saves, generation and acceptance stay on that server. See [server architecture and setup](docs/SERVER-ARCHITECTURE.md). Registry publishing and managed cloud hosting have not been performed.

## Chunk authoring

Chunk revisions support field comparisons, validated three-way consolidation, owner-scoped saved selections, and content-only sharing packages. See [versioning and sharing](docs/CHUNK-VERSIONING.md).

The engine includes a persistent Node.js chunk library and shared bootstrap with harness generation, refinement, approved revision loading, developer forks and conflict-aware merges, plus validated player story graphs. See [shared chunk library](docs/SHARED-CHUNK-LIBRARY.md) and [chunk authoring](docs/CHUNK-AUTHORING.md) for usage and current limits.


## Game controls

[Game Controls](docs/GAME-CONTROLS.md) defines keyboard/mouse and touchscreen parity, optional gamepads, custom-control guidelines and verification. Import held-action state, keyboard/pointer bindings, joystick math and gameplay presets from `@infinite-games/engine/client/controls`. Games own visual layouts and semantic action dispatch; existing clients are not automatically migrated. Engine, editor, UI and playtest skills follow this guide.
