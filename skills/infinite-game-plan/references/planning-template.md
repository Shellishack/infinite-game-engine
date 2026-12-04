# Adaptable game-design plan

Use the sections needed by the feature, combining or omitting irrelevant ones. This is a
writing aid, not a requirement to create a large document for every change. Lead with the
playable design and put implementation logistics after it.

## 1. Core experience and story

- Player fantasy, immediate goal, recurring decision and intended emotional arc.
- Current game context, explicit constraints and what this feature changes.
- Named actors and motives, opening situation, concrete turning points and consequences.
- Normal outcome and optional/alternate outcome, if in scope.
- Clearly excluded features and future possibilities where misunderstanding is likely.

Pair story and rules: **beat → player action → rule trigger → visible consequence**.
Write enough dialogue or clue text to establish the intended voice and puzzle logic.

## 2. System rules and complete catalogs

Start with shared rules: slots, uniqueness, eligibility, ownership, costs, interaction
pausing, replacement, stacking/caps and loss/reset behavior. Then use a compact catalog:

| Entry | Player-facing identity | Exact behavior | Cost/acquisition | Restrictions |
|---|---|---|---|---|
| Each required item/ability/enemy | Fantasy, appearance, role | Values, units, timing, targets | Attainable source or unlock | Caps, exceptions, incompatibilities |

Add specialized columns only when useful: active/passive type, enemy focus and counterplay,
visual silhouette, drop pool, prerequisite, cooldown, damage source, or achievement reward.
Separate public descriptions from precise hidden development rules.

Define acquisition as a rule, not just “random loot”: eligible source, chance, pool,
ownership filtering, guarantee, limit, full-capacity fallback and saved randomness.
Explain how choices compete and what changes in the player's behavior after obtaining them.

## 3. Campaign, encounters and secrets

Specify authored order, branching choices, location themes, objectives, enemy families and
boss dependencies as applicable. For each significant sequence:

1. Setup and motivation.
2. Clues the player can actually encounter.
3. Ordered actions and their validated conditions.
4. Success feedback, mechanical reward and narrative payoff.
5. Mistakes, failure, retries and one-time encounter/reward limits.
6. Departure, death and reconnect behavior.

Use independent quest/secret IDs when content may later move between generated levels.
For a demo, state the actual authored content and interpolation scope. Future generation
should preserve dependencies and reachability; it does not retroactively make a static
demo infinitely generatable.

### Specificity example: an optional pump-house secret

A worker's note says, “Keep the water moving, and the fire will wake.” Repairing the pump
before the last wave ends records one prerequisite. Defeating a named foreman records
another. After combat, opening the safe while the pump is operating grants a unique relic.
A broken pump can be repaired before departure; leaving fails the secret without blocking
ordinary travel. The foreman spawns once, and repeated safe interactions grant nothing.

This example, adapted from Deadledger, connects fiction, timing, infrastructure, combat,
searching and persistence. “Add a hidden relic puzzle” would leave those design decisions
to the implementer. Do not reuse the pump, number of waves or reward unless they fit the game.

## 4. Player interaction and sensory direction

Describe the full interaction loop, rather than only listing screens:

- Where an opportunity appears and how the player notices it.
- How desktop and touch players target/open it without an accidental combat action.
- What inspection reveals: exact effect, cost, prerequisites, replacement and resulting stats.
- Selection, confirmation/cancellation, disabled/rejected feedback and return to gameplay.
- Whether combat pauses and what happens to aim focus, ammunition and pending animations.
- Animation sequencing, sound cues, haptics if supported, and guarded input windows.
- Materials, silhouettes, textures, lighting, attachment anchors and contact/clipping constraints.
- HUD versus in-world objects, responsive layout and non-hover access to information.

Reference actual approved art, or label new visual directions as proposals/agent selections.
Keep visual delivery requirements concrete without prescribing an unrelated game's skin.

### Concept art

For new games and substantial visual changes, follow the planning skill's ImageGen workflow.
Place the selected images here or beside the scenes and interactions they illustrate.

```markdown
![Describe the player-visible scene, action, or state](design/concept-art/gameplay-view-v1.png)

Explain which framing, materials, silhouettes, or feedback to carry into implementation.
```

Use paths relative to the plan and link the saved prompts. If no usable image was generated,
include the intended visual brief and generation status.

## 5. Progression, economy and permanence

Define starting access, progression gates, meaningful build tradeoffs, upgrade ceilings,
resource sources/sinks and representative difficulty/reward values. For growth curves,
show a formula and several example stages. Explain the expected consequence of falling
behind or specializing; “exponential” alone is not a balance design.

Separate run inventory/equipment, permanent discoveries, achievements, cosmetics and any
deliberately persistent item. State whether permanent records grant combat power.
For memory/echo systems, specify qualifying events, what is remembered, validity filtering,
the next-run application, consumption and reconnect deduplication.

For achievements, enumerate exact requirements, counting sources, run/lifetime scope,
hidden presentation, reward, progress display and duplicate-event handling. “Add achievements”
is not a catalog.

## 6. Implementation, compatibility and acceptance

- Dependency-ordered feature slices; keep rules/catalogs distinct from presentation.
- Semantic actions and validation: item/mechanism IDs, ownership, prerequisites and costs.
- Shared effect calculation, trigger ownership, caps, per-event deduplication and cooldowns.
- Run/profile state, mid-sequence saves, seeded randomness, versioning and legacy migration.
- Game-owned generation guidelines and content contracts; current versus future capabilities.
- Mechanical test matrix: success, rejection, failure/retry, death, departure, reconnect,
  replacement, stacking, capacity and duplicate reward requests as relevant.
- Actual-play scenarios: ordinary completion, special route and supported input/layouts.
- Visual/audio/experience acceptance separately from code checks, with explicit unassessed areas.
- Delivery constraints inherited from the request, such as feature-sized commits or installer
  scope; do not turn one project's release preference into a universal rule.

Finish with a contradiction/reachability check. The same item must have the same effect,
acquisition and permanence everywhere in the document. Optional content cannot silently
block the main route. Proposed systems and intended balance are not shipped or validated facts.
