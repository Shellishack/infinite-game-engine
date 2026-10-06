# Seeds: prompts that initialize games

Status: proposed engine design. This document defines terminology and the future initialization flow; it does not implement generation.

## Definition

A **seed is the prompt that initializes a game**. It describes the experience the player wants the engine to create: a premise, setting, goal, atmosphere, characters, or any combination of these.

The player-facing meaning of seed is a meaningful prompt, rather than a random number or arbitrary string used to initialize a procedural random-number generator. A seed can be a sentence or a detailed description. It does not need a special syntax.

Example seeds:

> A quiet island adventure where I collect unusual creatures, make friends with the locals, and explore without feeling rushed.

> Escape a locked-down campus through hidden parkour routes while alien guards patrol the gates. Give me risky shortcuts and an exit portal to race toward.

> A warm, romantic interactive novel set in a floating city, with memorable characters and choices that slowly change our relationships.

## How a seed relates to other concepts

| Concept | Responsibility |
| --- | --- |
| Seed | The player's starting prompt: what game should begin? |
| Gameplay type | The supported mechanics and interaction structure used to realize that prompt |
| Vibe | How the player wants the experience to feel, informed by explicit choices and optional onboarding |
| World brief | The engine's reviewed interpretation of the seed, resolved against gameplay capabilities and current preferences |
| World/run | A particular persistent game instance created from a seed and an approved brief |

The seed is the creative starting point. The world brief is the structured generation contract derived from it. Preserve both: the engine's interpretation must not overwrite the player's original wording.

A seed may explicitly specify a gameplay type or vibe, or leave them open. Explicitly selected gameplay types constrain interpretation; when none is selected, the engine can suggest a supported type. Unspecified preferences can use optional onboarding information or documented defaults.

## Creating a seed

Support three entry paths:

1. **Write a seed:** the player describes the game they want in their own words.
2. **Build a seed from onboarding:** the engine drafts a prompt from favorite games, recent games, and the player's current intent. The player can inspect and edit that draft.
3. **Start with a suggested seed:** the player chooses a prepared example for a gameplay type. Skipping personalization uses a visible default prompt rather than requiring a form or inventing learned preferences.

All paths produce a readable prompt. Onboarding is optional; authoring a long prompt is also optional. A shared seed can be copied into a draft and customized before starting a new game.

## Initialization flow

1. Obtain the seed prompt through one of the entry paths.
2. Resolve it against the chosen gameplay type, supported engine capabilities, explicit limits, and the current vibe settings. Saved or inferred preferences fill gaps; they must not silently reverse an explicit request in the seed.
3. Produce a short world brief and a structured specification. Surface meaningful conflicts or unsupported requests before starting. For example, a request for a combat-free experience must not silently become a mandatory combat campaign.
4. Let the player edit the seed or accept the proposed interpretation. If another explicit selection contradicts the seed, show the conflict rather than silently choosing one.
5. Freeze the approved seed revision and world brief revision for this initialization, then create a separate world/run identity.
6. Give the AI harness the seed, approved brief, gameplay skill contracts, and required starting context. Generate and validate the initial playable content before publishing it.
7. Continue generating ahead of play from the same founding seed, the current approved brief, and the world's actual history.

The seed expresses intent; it cannot bypass engine rules, validation, or the capabilities of the selected gameplay adapter. After play begins, established world facts and saved consequences constrain future generation so the original prompt does not repeatedly reset the story.

## Storage and revisions

Proposed records should keep these concepts distinct:

- `seedId`: a technical identifier for a seed record; this is not the seed prompt itself.
- `seedPrompt`: the exact human-readable prompt.
- `seedRevision`: an immutable revision of that prompt once used to initialize a world.
- `origin`: player-authored, onboarding-assisted, suggested, or copied/shared.
- `worldId` / `runId`: identity of the particular experience created from the seed.
- `worldBriefRevision`: the approved interpretation and constraints used for generation.
- Generation metadata: gameplay adapter, skill, model, and relevant configuration versions.

Draft seeds can be freely edited. Starting a game preserves the exact revision used. A fundamental rewrite of the premise should create a new world or an explicit branch, not silently rewrite an existing save. A session-level vibe adjustment can update the world brief for future content while preserving the founding seed and established history.

Generation job and cache identities must include the seed revision together with world identity, relevant context, brief revision, and generation versions. Identical prompt text alone is insufficient to identify interchangeable generated content.

## Reuse and replay

Using the same seed prompt again asks for another game from the same starting idea. It does **not** promise identical maps, dialogue, loot, or events: preferences, model versions, generation settings, and model nondeterminism can produce different results.

Distinguish these actions in future UI:

- **Use this seed:** create a new game from the prompt, with its interpretation reviewed for the new session.
- **Continue this world:** resume its existing saved state and generated artifacts.
- **Replay this run:** reuse the recorded initial content and rules needed for a repeatable attempt, where the gameplay type supports it.

Exact replay depends on retaining validated artifacts and runtime configuration. Regenerating from the prompt is not an exact-replay mechanism.

## Internal randomness terminology

Procedural algorithms may still need numeric randomness for trap placement, loot rolls, or cosmetic variation. Call those internal values `rngSeed`, randomization parameters, or procedural randomization state. Keep them separate from the player-facing **seed prompt**.

Earlier plans that mention numeric seeds, deterministic seed retries, or procedural seed variants should be interpreted as internal randomization or recorded-run replay. Future implementation should use the clearer terminology. A **new seed** in the game initialization experience means a new starting prompt.

## Relationship to vibe onboarding

The optional [vibe alignment flow](vibe-alignment-plan.md) can help a player articulate a seed and refine its interpretation. Store a prompt approved for this game separately from a reusable player preference profile. Sharing a seed should share the selected prompt, not automatically expose the player's raw favorites, recent-play history, or private profile.

## Planned milestones

1. Define seed prompt, draft/revision, world identity, and world brief contracts.
2. Design the write, onboarding-assisted, suggested, and reuse entry paths.
3. Resolve prompts into supported, reviewable world briefs through the AI harness.
4. Carry seed and brief revisions through initial generation, continued generation, saves, and caching.
5. Expose separate controls for prompt reuse, continuing a world, and supported exact-run replay.

## Acceptance criteria

- A game can start from a readable prompt without entering a numeric/random seed.
- Optional onboarding produces an editable seed prompt rather than an opaque value.
- The original seed and approved interpretation remain available with the world.
- Explicit intent is preserved; conflicts and unsupported requests are surfaced.
- Reusing a prompt creates a distinct world unless the player explicitly continues or replays a recorded one.
- Internal randomization values cannot be mistaken for the player-facing seed.
- Later generation honors established world history and validated gameplay rules.
