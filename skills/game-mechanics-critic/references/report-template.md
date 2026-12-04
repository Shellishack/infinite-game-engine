# Mechanics critique template

When combined with the other lenses, write shared identity, coverage and event evidence once in the parent report. Reference the same event IDs here; do not duplicate the entire playthrough four times.

## Identity and coverage

Game/build, genre/intended audience, reviewer/session/input method, actual play segments, regions/milestones played, evidence paths, unassessed systems. Distinguish authored/cache/live content and direct control/evidence inspection/source analysis.

## Loop model

`Player goal → verb → legal state transition → cost/risk → visible feedback → reward/new option → next goal`

| Loop | Player's decision | Inputs/costs | State change/reward | Why repeat? | Evidence |
|---|---|---|---|---|---|
| Moment-to-moment | | | | | |
| Session/progression | | | | | |
| Continuing play | | | | | |

State the tested alternatives. What choice changed outcomes? What was compulsory repetition or waiting? Does an unlock add a new operation/constraint, change a useful ratio, or merely scale the same task?

Distinguish an earned prerequisite from the currency used to pay an unlock. Startup supplies, made items, transferred output and refunds have different provenance; the same achievement can unlock a purchase paid partly from starter stock.

## Numbers register

| Metric | Value + unit | Method | Window/sample | Evidence | Assumptions/limits |
|---|---|---|---|---|---|
| Action acknowledgement / stopping / jump reach | | measured or unassessed | | | |
| Time to first useful reward / next decision | | | | | |
| Resource inflows, spending and net change | | | | | |
| Production capacity and observed throughput | | | | | |
| Power/transport capacity and actual utilization | | | | | |
| Upgrade cost, changed choices, payback | | | | | |
| Failure loss and recovery effort/materials | | | | | |
| Repeated attempts and voluntarily chosen variations | | | | | |

Useful formulas, only when the mechanic supports them:

- Capacity = output quantity / cycle seconds; required feed = input quantity / cycle seconds.
- Sustainable chain output is bounded by its bottleneck, routing capacity and power availability.
- Utilization = actual output / feasible output over the same active window; include initial inventory and downtime.
- Stock change = earned + transferred in − consumed − transferred out; track personal/shared/inside-machine stock separately.
- Payback = upgrade cost / incremental net benefit per time, only with comparable units and genuine steady state. Otherwise report the vector of costs and benefits rather than inventing one scalar.

Do not calculate human engagement from these formulas. Collect genuine player comments, return choices and session context where available; distinguish desire from obligation or grind. Avoid a universal weighted score.

Label UI-displayed values, authoritative state samples, active simulation time and wall time explicitly. A one-batch window containing clicks, idle time and capture overhead is not steady-state recipe capacity. Continuous regeneration can make a sampled energy loss differ from the action's exact cost; preserve both rather than forcing them to match.

## Six-dimension judgments

For target-selection findings include `intended input/target → highlighted target → committed action → consequence`. A wrong assumption or coordinate-helper mistake is not automatically a game defect; check whether the interface communicated the actual target.

Input/game feel; rule/feedback clarity; strategy/agency; progression/reward relevance; economy/pacing; failure/recovery/replay. Give evidence and audience context for each, with unassessed where appropriate.

## Findings and development experiment

Finding ID; observed defect/design judgment/inferred risk; condition and event; player consequence; severity/confidence; numbers that support or limit it; options/tradeoff; before/after replay with success condition. Preserve strengths explicitly. Finish with one prioritized loop experiment and what would disprove the diagnosis.
