# Few-shot critique examples

## Published examples: useful criticism can praise or criticize

These short summaries are paraphrases, not quotations. Publication context is historical; do not assume the observations describe later patches. Our explanation of why the examples are useful is editorial analysis, not an assertion from the outlet.

**Positive, systems/theme:** Rick Lane's Factorio review (PC Gamer, 24 August 2020) connects factory pollution with hostile creatures, explaining how manufacturing consequences express the theme through gameplay. Useful because praise identifies a specific causal relationship rather than merely saying the game is addictive. [Source](https://www.pcgamer.com/factorio-review/).

**Negative, interaction/exploration:** Michael Higham's Starfield review (GameSpot, 31 August 2023) describes map selections, transitions and loading segments, then explains how that journey structure diminishes the sense of discovery. Useful because the criticism ties an experienced sequence to the game's exploration promise. It is not a claim about the current patched game. [Source](https://www.gamespot.com/reviews/starfield-review-to-infinity-but-not-beyond/1900-6418110/).

A media review need not prescribe a code fix to be valuable. For our development loop, translate the supported diagnosis into an experiment; preserve its reasoning and do not pretend the reviewer endorsed your proposed implementation.

## Original contrastive examples (fictional training scenarios)

The following statements, filenames and reproduction details are invented illustrations. They are not publisher quotations, not real findings for the current build, and not judgments of named journalists. Never paste them into a live report as evidence.

### Aesthetics

Bad: “Ugly graphics. Use a better engine.”

Good: “In the cave image, the bright outdoor panorama remains visible behind excavated walls. The opening reads as missing terrain rather than an underground chamber. Keep the warm skyline above ground, add a darker geological backing below, and compare the same opening before/after. That improves depth cues without hiding the ore silhouette.”

Why: identifies a visible inconsistency, player impact, a focused option and a check; it does not substitute personal insult or technology choice for analysis.

### Interaction and feedback

Bad: “Controls are trash.”

Good: “A short right tap moves the character to the next whole block after release in this recorded sequence. That prevents small adjustments beside machines. Test fractional stopping and simultaneous jump/walk through the normal client; fix input/motion handling rather than simply raising speed.”

Why: repeatable input/result, consequence and diagnostic direction. The critic must actually observe or reproduce this behavior before reporting it.

### Terrain and recovery

Bad: “The cave is impossible; remove caves.”

Good: “After mining the floor seam, this route drops below the return ledge. I could not exit with the available jump. A nearby supported foothold may solve it; show its requirements and test a physical return. Until that attempt succeeds, emergency recall establishes recovery but not walkability.”

Why: respects intended gameplay, admits uncertainty and distinguishes two different claims. An unproven solution is proposed as a test, not stated as fact.

### UI and pacing

Bad: “Too many menus. Make everything automatic.”

Good: “To diagnose stalled production I reopened three machine modals: fuel, power and missing ore were split across them. A world status cue or linked inspection could reduce this repeated interruption while keeping manual loading meaningful. Compare troubleshooting steps and verify that the player can still understand resource costs.”

Why: specific sequence, pacing consequence and options with a tradeoff; it avoids prescribing a different core loop as the only acceptable answer.

### Praise that gives usable feedback

Bad: “Looks amazing and works perfectly—10/10.”

Good: “The output slot changes from empty to one ready item, while the loaded-ore count decreases by the recipe amount. Preserve that visible cause/result relationship when simplifying the panel. This supports comprehension of the tested recipe; it does not establish the late-game economy.”

Why: identifies a strength to preserve and limits the claim to observed coverage.

### Multiplayer, evidence and tone

Bad: “Four sockets connected, so co-op is fun and balanced.”

Good: “The dispute test awarded stored output only once and reconnect retained identity. That supports authority/persistence. I have not played a shared expedition with four people, so coordination, role balance and social enjoyment remain unassessed.”

Why: separates a technical result from an experiential conclusion.

Bad: “The developer is lazy; this game is objectively boring.”

Good: “In this early-game slice, the first three unlocks changed quantities but not the decisions I made. My judgment is that progression feels repetitive for players seeking new planning problems. Test an unlock with a new constraint or tradeoff; do not claim the entire game has no depth until later systems are played.”

Why: critiques the experience rather than the person, makes taste/context explicit, and avoids a release-wide conclusion from a slice.

Bad: “The sprite moved smoothly, so held-key movement is fixed.”

Good: “The held-left sequence has69visible frames, but gameplay position barely advances while the sprite drifts. This does not pass responsiveness. Trace input receipt, simulation progress and rendering together; retest native down/up plus jump under a healthy frame cadence. Preserve exact-cell targeting while correcting timing.”

Why: distinguishes animation from actual mechanics, includes a constructive diagnostic and an observable retest, and does not turn sparse/background-throttled screenshots into a smoothness verdict.
