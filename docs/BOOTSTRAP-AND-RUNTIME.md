# Bootstrap and runtime generation boundary

This boundary is implemented for the three new game clients through the shared rule runtime, executable module compiler and isolated code API. See [executable gameplay](EXECUTABLE-GAMEPLAY.md) for the supported language, capabilities, APIs and verification.

## Server-first runtime with shared client services

The authoritative engine runs as an npm-installed Express server started through its CLI. Each browser website embeds client-safe engine services and its own game presentation/prediction package. Clients may connect to localhost or an explicitly configured remote engine endpoint. See [server architecture](SERVER-ARCHITECTURE.md). The engine provides lifecycle, simulation scheduling, input/transport, resource loading, generation requests, caching, publication and behavior execution interfaces. Game packages provide their own rules, mechanics, progression, scenes, controls and generation skills.

For co-op, the host runs the same simulation contracts as the authority. Clients execute the applicable local logic for presentation, prediction and agent behavior, while committed shared state remains host-authoritative. Harness credentials and provider calls stay on the host; each client has an engine API for requesting work.

## Bootstrap prepares the game

Bootstrap is the preferred place to generate, assemble and validate executable gameplay logic. It selects reusable common modules, generates game-specific glue or additional modules where needed, prepares initial content and art, and produces a versioned game package.

The package manifest pins its rules/module versions, required engine capabilities, behavior API version, resource references and generation skill contracts. Bootstrap must verify the assembled game can run and its core progression is achievable before releasing the package to a client. The executable module compiler generates/assembles modules, validates scenarios and packages them with the compiled project client. The editor skill authors the broader project and client.

## Runtime prepares the experience

Normal runtime generation produces assets, storytelling, world/content data and individual-agent behavior proposals. The engine requests work from immutable, bounded context, prepares ahead of demand, validates results, caches them and publishes complete versions without blocking movement or rendering.

Existing chunks keep their accepted asset packs unless the user requests regeneration. Narrative proposals cannot retroactively change committed history, rewards or progression. Media files never implicitly define collision or executable rules.

Agent behavior may be generated as declarative logic or code. Behavior code is a separate versioned artifact executed through an isolated behavior runtime and a narrow SDK. It reads an allowed agent/world snapshot and returns intentions or requests supported game actions. The authoritative game logic decides whether those actions are legal. It does not receive direct save mutation, filesystem, credential or unrestricted network access. Time limits, cancellation, stale-result checks and a deterministic fallback belong to the engine.

Core gameplay logic can also be generated at runtime when explicitly requested as a game extension. That uses a separate bootstrap/validation path and a versioned rules update, with compatibility and migration checks. An ordinary asset, story or agent-behavior job cannot silently rewrite the game's core rules.

## Current implementation

Implemented: shared client services, project-owned game rules/scenes/controls, host-authoritative simulation and saves, asynchronous content/media jobs, validation, chunk pinning, asset previews and rollback, and optional frontier preparation.

Engine editor/runtime/community skills now define the authoring workflow. `bootstrap-project.mjs` validates the project-owned `gameplay.md`, rules/client/server entrypoints and game skills, can run the project's tests/build, and writes a versioned package manifest. The editing skill authors the project; the executable module compiler now supports harness-generated mechanics, reusable module assembly and host/client scenario validation.

The shared runtime also embeds a community library with validated export, publication, download/cache and import alongside bootstrap content and live generation. The three clients execute full project rule reducers and fixed ticks with prediction/reconciliation. Separate persisted code jobs generate isolated agent behaviors and versioned core extensions, validate them, stage host previews, and support atomic activation and module rollback. Community packages remain content/media only; executable code is a separately validated path. The v1 extension API adds/replaces bounded rule modules rather than hot-replacing arbitrary authored JavaScript.
