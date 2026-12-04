---
name: infinite-game-plan
description: Write detailed game-design and development plans that connect story, exact mechanics, content catalogs, player interactions, illustrated art direction, progression and acceptance. Use for a new game or a substantial feature specification, rather than a code-only task list.
---

# Game design and development planning

Produce a designer's playable specification: explain what happens, why the player cares,
what choices they make, and exactly how the game responds. An engineering roadmap belongs
at the end; it does not substitute for designing the game.

This style comes from the developer-approved Deadledger **Six Rings, the Soulbound Glove,
and Achievements** plan. Reuse its specificity and causal connections, not its six-level
structure, equipment counts, Western theme or particular numerical values.

## Establish the design contract

Read the target game's `AGENTS.md`, `gameplay.md` and relevant story/art/UI contracts.
Separate the developer's decisions, existing implemented behavior, proposed new rules and
future work. Preserve explicit constraints and previously selected references. Write in
the developer's requested language; use English when no other language is requested.

Scale detail to the assignment. A single mechanic may need a short specification; an
interlocking progression feature needs catalogs, sequences and persistence rules. Do not
invent unrelated systems merely to fill a template. Resolve routine design choices with
clear proposals; identify material unknowns instead of leaving contradictory alternatives
inside the implementation contract.

For a substantial plan, use [the adaptable planning template](references/planning-template.md).
Keep gameplay/mechanics, aesthetics and storytelling equally authoritative. Coordinate with
[the editor's design-first workflow](../infinite-game-editor/references/three-pillars.md).
Concept art is part of the planning deliverable. Start game implementation only when
requested, and follow the editor workflow and the developer's requested review mode.

## Generate and embed concept art

By default, attempt ImageGen for a new game plan or a feature plan that materially changes
what the player sees. This applies when the developer asks only for a plan. Respect explicit
text-only requests and approved visual constraints. Follow the ImageGen skill when available.

Use the plan's mechanics, story and visual direction to prompt a representative in-game scene
or a key player interaction. Show the HUD in context when it matters. Add distinct references,
such as character poses or a different game state, when they clarify a design decision.

Inspect and select the results. Save the selected files and their prompts with the plan
in a project-owned design folder. Embed each selected image where it informs the Markdown
plan using a relative image path, descriptive alt text and a short caption explaining what
to carry into implementation. Record the revision and who selected it. Verify that each
embedded path resolves to the saved image.

If ImageGen is unavailable or fails to produce a usable result, finish the plan with the
intended concept prompts and a brief note that image generation is pending.

## Design from the player's experience down to explicit rules

1. **Core experience and story.** State the fantasy, immediate goal, stakes and recurring
   decisions. Write a concrete opening, relevant NPC motives, turning points and payoff.
   Connect each major story beat to an action, trigger and visible consequence. Include
   actual clue/dialogue examples when their wording matters to understanding a mechanic.
2. **Complete content within scope.** Enumerate the items, abilities, enemies, locations,
   rewards or achievements needed for this feature. Give each a purpose and acquisition
   path. For abilities, distinguish active actions, passive triggers and simple stat
   upgrades; names and icons alone do not create different playstyles.
3. **Exact mechanics.** Specify eligibility, input, target, cost, timing, result, limits,
   stacking and reset behavior. Use units and define percentage points versus relative
   percentages. Name the base value, order of operations, caps and rounding when relevant.
   If the current game has no spread mechanic, do not advertise an undefined accuracy
   percentage: describe the assistance or precision behavior that actually exists.
4. **Player interactions and presentation.** Explain discovery, inspection, selection,
   confirmation, replacement, cancellation and return to play. Cover keyboard/mouse and
   touch equivalents for relevant actions. Describe the actual HUD, physical objects,
   animations, textures, sounds and feedback, including priority and input-lock timing.
   State the required asset style and attachment/contact constraints rather than saying
   only “make it polished.” Keep sourcing/production choices consistent with game skills.
5. **Progression and consequences.** Explain how a build changes decisions, what competes
   for a slot/resource, and what the player gives up. Specify campaign order or branching,
   economy sources/sinks, difficulty growth and rewards. For exponential progression,
   provide formulas and representative stages; distinguish intended balance from balance
   validated by actual play. Optional secrets must have explicit failure/departure behavior
   and must not accidentally become requirements for ordinary completion.

## Close the rules that implementation would otherwise guess

For each important system, answer the relevant questions:

- What starts it, what counts toward it, and who is eligible? What explicitly does not count?
- Which event source owns the result? Can a volley, ricochet, damage-over-time tick or
  repeated interaction trigger it more than once? How are competing effects ordered?
- What happens when resources, slots, targets or capacity are unavailable? Does a capacity
  change create ammunition, healing or a cooldown reset? Specify the intended invariant.
- Can the player fail, retry, leave, die, reconnect or resume midway? What is saved, consumed,
  restored or permanently lost? Distinguish discovery from ownership and a run from a profile.
- Which random choices are authoritative and saved? Does resuming preserve the existing
  attempt, reward, shuffle or cooldown? How are one-time encounters and rewards protected?
- What does the player know now, what is intentionally mysterious, and what must developers
  know precisely? Keep hidden mechanics testable without spoiling them in public item copy.

Use a short state sequence or table where it clarifies a puzzle, ability, encounter or
opening animation. Include first attempt, success, failure, retry and terminal/departure
states as applicable. Do not add speculative edge cases unrelated to the design.

## Make the plan implementable and verifiable

End with dependency-ordered implementation slices, shared catalogs/effect aggregation,
semantic actions, authority boundaries, saved state and migration behavior. Clients may
request interactions; rendering must not decide rewards or damage. For generated content,
state the game-owned generation rules, stable IDs, dependencies and reachability constraints.
Separate current demo content from later interpolation, community or live-generation work;
do not describe a planned service as available.

Define acceptance in two layers:

- **Mechanical:** observable examples and tests for rules, stacking/caps, costs, duplicate
  events, retries, persistence, migration and valid/invalid actions. Include at least a normal
  route and the feature's special/failure route when both are material.
- **Experienced:** real-control play, inspected animation/visual captures, readable layouts,
  puzzle discoverability, feedback and enjoyment. Numerical tests do not prove art quality,
  clarity or fun. Label emulated versus physical devices and observed versus unassessed work.

Before delivery, audit contradictions across catalogs, story, interactions and save rules.
Every advertised reward needs an attainable path; every hidden dependency needs a viable
route; every promised effect needs a defined behavior. Keep future ideas out of current
acceptance criteria unless they are explicitly in scope.

Save the detailed plan in the game project and integrate its stable mechanics into the
root `gameplay.md`, preserving the project's documentation conventions. Engine skills teach
the method; game-specific plots, catalogs and numerical rules remain game-owned. A finished
plan is a proposal/specification, not evidence that the game has already been implemented.
