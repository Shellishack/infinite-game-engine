# Infinite Games engine plan

Implementation status: `src/` now contains a small shared runtime used by the first playable Infinite Novel Game and Infinite Tower Defense prototypes. It includes validated skill-guided content jobs, prompt-seeded runs, saved JSON worlds, and optional model/Jev adapters. The broader milestones below remain future work; this package is not yet the complete platform described by the plan.

## Purpose

Build an open-source runtime harness for games that request generated content while players explore. The engine remains authoritative for rules and state; a capable AI harness proposes content through skills for the selected gameplay type.

A **seed** is the human-readable prompt that initializes a game. It captures the starting idea and is interpreted into an approved world brief. See [Seeds: prompts that initialize games](seed-plan.md) for initialization, revisions, prompt reuse, and the distinction from internal procedural randomness.

Gameplay type defines how a game works; player vibe defines how the experience should feel. Optional onboarding will use favorite games, recent games, and current mood to build a player-approved world brief. See [Player vibe alignment and optional onboarding](vibe-alignment-plan.md) for the proposed experience, preference model, generation integration, and milestones.

The new composition API can assemble multiple registered gameplay modules with one game style into an adapter for the current runtime. See [Composing gameplay and game styles](game-composition-plan.md) for its contracts, compatibility checks, and remaining project migration work. Existing playable projects still provide one authored adapter per world.

AI feature toggles, decision backends, model selection, and reasoning controls belong to the shared engine's settings layer. Gameplay adapters request capabilities through a common harness interface and do not manage providers themselves. See [Engine-level AI harness settings](ai-harness-settings-plan.md) for the proposed controls, routing, disabled behavior, and configuration lifecycle.

## Proposed flow

1. A game client requests a resource by stable content identity.
2. The runtime returns a validated cached artifact, or schedules generation and reports an explicit pending state.
3. The AI harness receives the founding seed prompt, bounded game context, the approved world brief revision, and a skill contract, then proposes structured content and assets. Skipped onboarding uses a suggested seed and the gameplay type's documented defaults.
4. Validators check schemas, references, safety, compatibility, and game rules before publication.
5. Published artifacts are cached and delivered through ordinary resource URLs. Prefetch and buffering prepare likely next resources.
6. Save data records artifact identity and version so revisiting a place remains consistent.

## Milestones

- Define game-agnostic request, job, artifact, cache, and versioning interfaces.
- Define seed prompts and their approved interpretations as the entry point for game initialization; keep procedural randomization values separate.
- Extract reusable harness patterns from Infinite Pokémon without disrupting its independent repository.
- Add one reference adapter and local harness provider; measure latency, failures, and cache hits.
- Plan and implement shared AI harness settings and provider-neutral decision contracts, including optional specialized classifiers and LLM alternatives, after their capability requirements are validated.
- Add optional vibe onboarding and world brief contracts, then carry the approved brief through generation, validation, and cache identity.
- Support multiplayer with one authoritative host and clear ownership of generation usage.
- Add optional hosted model routing (OpenRouter initially) and usage accounting only after authentication, billing, and security design are ready.

## Boundaries

The engine code and core generation skills should be open source. Mechanics and skills for each gameplay type remain in each `infinite-[game]` repository. The future hosted service belongs in `engine-website/`; no billing or token API is implemented yet. Do not assume generation is instantaneous or that all assets can be generated reliably.
