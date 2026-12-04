# Report contract

Deliver `critic.md` and `findings.json` under the assigned artifact directory. Use filenames as evidence only if the files exist. A report about recordings must say evidence review; direct play requires actual input evidence.

Reporting is a required part of this skill, including when delegated. Each critic writes its own report before returning; the coordinator's summary does not substitute for it. Use [the report template](report-template.md). Run `node --experimental-strip-types scripts/validate_report.ts <report-directory>` from this skill directory, or resolve the script's absolute path. A blocked review still delivers a provisional report documenting the blocker and unassessed dimensions.

critic.md: build/environment and methods; concise experience thesis; dimensional judgments with aesthetics/interaction/terrain/UI mandatory; strengths worth preserving; prioritized findings; limitations/unassessed areas; next experiments or verification needs. Narrative spoilers, if any, go after a warning. Partial builds get provisional conclusions. Scores are not required.

findings.json uses format `infinite-games-critique`, version 1, with:

For new whole-game reviews also set `reviewScope: "whole-game"`, include explicit `mechanics`, `storytelling` and `player-experience` dimensional entries, and `mechanicsNumbers`. Each number has name, value/unit, method (`measured`, `source-calculated`, or `unassessed`), evidence, observation window, sample/assumptions; source calculations also carry a formula. Use null and a reason for unassessed values. Do not invent numeric scores for emotion or retention. Include `templateFeedback` with useful fields, friction/overclaim risks and a proposed revision or a reason for no change. Focused and existing reports keep their narrower contract.

`whole-game` describes lens breadth, not completion of every chapter. Keep its verdict provisional when coverage is partial. A pre-play blocker uses `setupStatus: "blocked-before-play"`, evidence-only method, null play endpoints and null world/player/context identifiers in a token-free manifest. Include expected/current acceptance identity and failure evidence. It is not READY and cannot satisfy panel overlap or support a gameplay-quality verdict. Archive it before a later actual-play report. Record ready/played/interrupted setup status explicitly for subsequent attempts; do not count setup/waiting as play.

- game, buildIdentity, method (direct / automated-plus-inspection / evidence-only), environment, coverage, unassessed and evidencePaths.
- criticId, panelId and lens for a panel review; playStartedAt and playFinishedAt as timezone-qualified ISO 8601 timestamps of actual browser play. Setup/writing are excluded; use null if no play occurred. Keep ordered input evidence with timestamps, build and session identity so the coordinator can substantiate concurrent play. Evidence-only reviews cannot satisfy a direct-play panel.
- If play is interrupted or restarted, include playSegments with startedAt/finishedAt per uninterrupted segment. The panel validator checks overlap between real segments, excluding restart gaps. Overall endpoints alone are insufficient for interrupted sessions.
- New concurrent panels also retain `session-manifest.json` with critic/build, URL, world/player IDs, browser/context identity, viewport, input method and evidence paths (no tokens). Ordered input evidence records attempted controls with submission/completion timestamps and before/after state; preserve failed inputs too. The coordinator inspects inputs from each distinct instance during overlapping play. Session manifests and structural checks alone cannot prove play.
- dimensions: entries with dimension, judgment (strong / adequate / needs-work / unassessed / not-applicable), rationale and evidence.
- strengths: supported positive findings, not a forced quota.
- findings: each has id, category, kind (observed-defect / design-judgment / inferred-risk), priority (P0–P3), confidence, title, observation, playerImpact, reproduction or observationConditions, evidence, improvementOptions, tradeoffs and verification. Unknown cause/solution is allowed; say what must be investigated.
- verdict: provisional plus a short summary; do not calculate quality from test counts.

For development triage, create a separate record accepting, disputing with evidence, deferring or requesting further observation for each issue. Do not overwrite the critic's findings to match the developer's desired conclusion. Deduplicate related symptoms while retaining their evidence.
