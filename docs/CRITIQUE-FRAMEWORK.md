# Research-based game critique framework

Framework published 2026-10-07. Research baseline collected 2026-10-06. Ongoing cadence requested by the user: **after each game playtest**.

## Four skills and templates

| Lens | Skill | Template | Research reference |
|---|---|---|---|
| Mechanics | [Game Mechanics Critic](../skills/game-mechanics-critic/SKILL.md) | [Loop model and numbers register](../skills/game-mechanics-critic/references/report-template.md) | [Six dimension patterns](../skills/game-mechanics-critic/references/source-patterns.md) |
| Storytelling | [Game Storytelling Critic](../skills/game-storytelling-critic/SKILL.md) | [Premise, beats and consequences](../skills/game-storytelling-critic/references/report-template.md) | [Six dimension patterns](../skills/game-storytelling-critic/references/source-patterns.md) |
| Aesthetics | [Game Aesthetics Critic](../skills/game-aesthetics-critic/SKILL.md) | [Presentation and capture matrix](../skills/game-aesthetics-critic/references/report-template.md) | [Six dimension patterns](../skills/game-aesthetics-critic/references/source-patterns.md) |
| Subjective response | [Player Experience Critic](../skills/game-player-experience-critic/SKILL.md) | [Context, episodes and disagreement](../skills/game-player-experience-critic/references/report-template.md) | [Six dimension patterns](../skills/game-player-experience-critic/references/source-patterns.md) |

Storytelling and mechanics lead the experience analysis: what motivates the player, what changes, and what makes the next decision or repetition worthwhile? Aesthetics and contextual response explain how those systems are communicated and experienced. The [24-subdimension taxonomy](../skills/game-critics/references/dimensions.json) organizes these questions; it is not a weighted scoring formula.

## 100-review research baseline

[Source index with original annotations](../skills/game-critics/references/review-research/source-index.md) · [structured corpus](../skills/game-critics/references/review-research/corpus-v1.json) · [coverage/coding counts](../skills/game-critics/references/review-research/coverage-v1.json) · [exclusions](../skills/game-critics/references/review-research/exclusions-v1.json).

100 unique game-review articles: 42 PC Gamer, 26 Rock Paper Shotgun, 25 Eurogamer, and 7 GamesRadar+. Each has its source URL, author/date when extracted, access timestamp, body hash, publication context, analyst genre label, reading-depth disclosure, dimension tags and an original analysis note. Different reviews of the same game count as different articles, not different games. Hardware, archive, comment and failed-fetch pages do not count; two hardware selections discovered while reading were replaced before final inclusion.

This is purposive/access-biased, English-language, single-analyst **selected-passage analysis**, not full-article reading, playtesting those 100 games, a random sample or a representative audience survey. Genre descriptions are analyst labels; their 62 variants do not mean 62 distinct established genres. Coding frequency reflects this dataset and can miss topics outside inspected passages. It is not a priority weight, agreement rate or absence claim.

Raw fetched articles stay in the unshipped `.cache`. Shipped resources contain metadata and original paraphrases, not article bodies, publisher scores/formulas, branding or copied critical voice. Publisher reviews retain their own copyright and historical patch/platform context. Reference examples show both praise and criticism; fictional weak/strong feedback is labelled, without pretending named journalists or imaginary participants made those statements.

## Numbers and engagement

The mechanics template registers inputs/costs, output and power rates, reward timing, bottlenecks, changed choices and failure/recovery consequences with units, method, evidence window and assumptions. The [catalog helper](../skills/game-mechanics-critic/scripts/analyze-catalog.ts) accepts JSON and calculates nominal recipe rates/feed ratios. Run it with `node --experimental-strip-types`. It executes no generated code and does not claim measured throughput or enjoyment.

For example, current Automation source definitions imply 1 ore / 3 s from a Drill and a 2 ore / 4 s Furnace requirement, a 1.5 producer-capacity ratio per Furnace. Placement, resource deposits, routing, initial stock, downtime and power still require actual play. A satisfying repeat loop can involve mastery, useful combinations, curiosity or attachment; a rising counter or successful automated run cannot establish human retention or addictiveness. Authentic human reactions remain separately attributed.

## Application and maintenance

[Game Critics](../skills/game-critics/SKILL.md) routes whole-game reviews through all four templates. [Independent Game Review](../skills/infinite-game-review/SKILL.md) assigns three concurrent reviewers primary mechanics, story, and aesthetics/player lenses; each controls a distinct instance and still covers every core lens. Whole-game breadth does not mean every ending was played. Source calculations, analyst judgment, human response and unassessed coverage remain distinct.

The report validator requires numeric provenance, an explicit storytelling entry and template feedback for new whole-game reports. A pre-play acceptance blocker cannot claim READY, gameplay intervals, human response or a concurrent-play pass. Failed setup is archived before a successful attempt. Current applied Automation panel uses a legitimately built/verified stable test snapshot because shared-engine edits repeatedly changed the original candidate's acceptance identity. No gate was bypassed and no user's world was copied/reset.

The applied panel is complete: [Automation storytelling/mechanics critique](../../games/infinite-automation/docs/STORY-MECHANICS-CRITIQUE.md) and [three-report synthesis/input evidence](../.cache/critique-lenses-panel-2026-10-07/panel-summary.md). All three controlled distinct instances, completed earned production/research and returned validated four-lens reports. Actual resumed play overlapped for nearly four minutes; no idle/setup gap counted. Their template feedback produced revision1.2 without silently changing corpus-v1.

After every completed, failed or blocked playtest follow [continuous improvement](../skills/game-critics/references/continuous-improvement.md): preserve original evidence, triage game experiments, inspect template usefulness, add justified examples/questions and record a revision or no-change outcome. [Framework revisions](../skills/game-critics/references/framework-revisions.json) tracks reasons and evidence. The first applied setup already improved the pre-play blocker/completion wording. This workflow does not schedule background runs between playtests.

## Validation

The resource validator checks four complete lens packages, 24 source-linked subdimensions, 100 unique substantive source notes, matching coding counts and absence of shipped article bodies. Structural checks complement manual passage/capture inspection. Helpers have 11 regression checks covering source uniqueness, uninspected-note rejection, prohibited article bodies, quantitative units/ratios, invalid data, missing story coverage, unsupported measurements, formula provenance and pre-play claims. Skills also undergo frontmatter/reference validation before handoff.
