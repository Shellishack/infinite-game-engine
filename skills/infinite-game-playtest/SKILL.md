---
name: infinite-game-playtest
description: Play an Infinite Games build through real controls, inspect screenshots and feedback, and produce evidence for the next development iteration. Use for game playtesting and player-experience verification rather than unit tests alone.
---

# Playtest

Read the target project's AGENTS.md and gameplay.md. The game project owns design and mechanics; this engine skill owns the test workflow. Use [the coverage workflow](../../docs/PLAYTESTING.md) and [scenario guidance](references/scenarios.md). Review pending findings before the next implementation cycle.

Read `supportedDevices` from the game's `engine.project.json` and follow the [client test matrix](../../docs/PLAYTESTING.md#supported-devices). Run all required input modes on the compiled build and report coverage per declared target.

For clients authored with the [shared home screen](../../docs/PROJECT-LAYOUT.md#game-home-screen), open a fresh session in each required input mode. Verify the visible engine credit and GitHub destination, then activate Play using that mode and confirm that gameplay starts.

For mobile targets, offer the developer a playable [device preview](../../docs/PLAYTESTING.md#interactive-mobile-preview). When the developer asks to preview, open the game in the matching device mode and leave it ready for them to try.

Use [Playwright-first browser testing](../../docs/PLAYTESTING.md#browser-testing-tools) to drive end-to-end player interactions quickly. Codex Browser, other browser-use tools, and direct Chromium controls are also suitable. Do not use desktop Computer Use for playtests.

Build/check the candidate, then play its compiled client in an isolated normal world through actual keyboard, pointer or supported touch controls. Explore, earn/spend resources, use the core system, encounter a rejected action, recover, and advance a meaningful goal. Do not use fixture/debug teleports, grant supplies, accelerate the simulation or mutate saves to pass a playtest. Authored travel or recovery through normal controls is valid gameplay, but emergency recall does not prove physical walkability. Label fixture/transport checks separately. Keep the user's active save intact.

There is no session-duration gate or cap. Finish on scenario coverage; individual-operation watchdogs expose blocked goals rather than mark success. Record actual duration, build identity, inputs, errors, progression and controls used. Capture before/after action images, world/terrain views, modals and supported responsive layouts. Open the images; successful rendering is not aesthetic acceptance. Listening, human learnability and real-device claims require corresponding evidence.

For keyboard movement, use native browser keyboard down/up, hold each direction across several simulation updates, and press jump while direction remains held. Pointer testing moves the cursor onto distinct objects and terrain cells before clicking; compare hover indication, HUD action and committed result. Touch buttons, DOM-dispatched key events and source inspection do not substitute for this coverage. Record actions with timestamps and preserve unsuccessful attempts. Keep the test tab visible/active; report visibility and frame counts. A background-throttled run or sparse samples cannot pass smoothness. Compare authoritative/gameplay position with rendered position so animation alone cannot hide stalled simulation or snap-back. Require actual sustained progression and release stability, not merely monotonic sprite frames.

For the existing Automation adapter, from its project run `npm run iterate`, or after a verified build run `node ../../engine/scripts/playtest-automation.mjs --physical --co-op --full --round <name>`. That adapter is game-specific. Do not use its mechanics/scenarios as a universal test for other games; author coverage matching the target design.

## Independent criticism

After capturing raw evidence, invoke [Independent Game Review](../infinite-game-review/SKILL.md). It dispatches a separate sub-agent that loads [Game Critics](../game-critics/SKILL.md), plays the candidate and judges player experience. Give it build/gameplay information and raw evidence, not the developer's preferred conclusions. Wait for the review before claiming the cycle is complete. Criticism does not replace mechanical acceptance; mechanical acceptance does not establish quality.

Keep the raw playtest report, independent critic report and developer triage distinct. Mark issues accepted, disputed with evidence, deferred or untested; preserve disagreements. Turn accepted findings into implementation tasks with a verification condition and update the game's next-cycle handoff. Recheck changed behavior and compare equivalent screenshots on the next round. Only implement fixes when the user's task authorizes development; a review-only request stays review-only.

## Shared game controls

Follow [Game Controls](../../docs/GAME-CONTROLS.md) for every authored or changed control system. Plan keyboard/mouse and touchscreen equivalents for every gameplay action in the game-owned `gameplay.md`; gamepad support is optional. Reuse `@infinite-games/engine/client/controls` presets and input helpers where appropriate, or implement custom adapters under the same semantic-action, simultaneous-pointer, focus/cancellation and server-authority contract. Include touch layouts in the selected visual references before production UI implementation; show them first and honor review checkpoints when requested. Verify the input modes required by the configured targets and disclose emulation versus real-device evidence; shared helper tests do not verify a game integration.

## Evidence durability after interrupted reviews
Persist each real-control action timestamp, screenshot path and token-free world/player identity to disk as soon as it is captured. Do not keep the only UTC play interval or input log in a persistent REPL: a kernel reset can erase it. On interruption, retain the segment, distinguish setup from actual play, and explicitly mark missing identifiers or unobserved mechanics. Validate each critic report independently before attempting panel validation; absent dimensions should be reported as unassessed, never fabricated. This clarification follows the Deadledger balance review's kernel resets and incomplete interface report.
