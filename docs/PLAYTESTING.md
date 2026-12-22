# Playtesting in the development loop

Packaged entrypoint: [Playtest](../skills/infinite-game-playtest/SKILL.md). Its independent review stage invokes [Independent Game Review](../skills/infinite-game-review/SKILL.md), which launches three concurrent children that each read [Game Critics](../skills/game-critics/SKILL.md). Each plays an isolated copy of the same build and delivers its own critic.md, findings.json and screenshots. Validate individual completeness and actual play overlap with the packaged report validator, inspect input evidence, then write a separate attributed panel summary. The specialist's rubric, publisher-informed examples and report contract ship with the engine. Keep critic results separate from developer triage; do not preseed reviewers with accepted fixes or desired conclusions.

Every iteration that changes playable behavior must run a coverage-based browser playtest after unit checks, compilation and engine acceptance. Passing acceptance verifies mechanics; it does not establish that the game is enjoyable. Review the playtest report before calling an iteration complete.

## Story, mechanics, aesthetics and player response

Whole-game critique now uses four engine-packaged lenses: `game-storytelling-critic`, `game-mechanics-critic`, `game-aesthetics-critic`, and `game-player-experience-critic`. Their report templates and source patterns cover24 subdimensions, informed by100 inspected review articles; source notes explicitly disclose selected-passage depth and sampling bias. Mechanics reports register costs, rates, pacing, constraints and recovery with units/method/evidence. Story reports trace motivation and delivered consequences, including emergent systems and generated continuity when actually available. Player response names the real respondent/context; it is not computed from successful tests.

After **each** playtest, including blocked runs, follow [critique-framework maintenance](../skills/game-critics/references/continuous-improvement.md). Preserve original criticism, record useful/missing/confusing template fields, and update only evidence-supported examples/questions. Carry the resulting game experiment and framework revision or no-change assessment into the handoff. Never silently replace an earlier corpus or turn absent live-generation/human evidence into a positive judgment.

## Browser testing tools

Use Playwright by default for fast, repeatable end-to-end testing of the compiled game. Reuse existing browser scenarios and drive the game with Playwright's keyboard, mouse or touch controls. Assert observable results through the client and check committed game state when available. Use Codex Browser, other browser-use tools, or direct Chromium controls for exploratory play and evidence capture as needed.

Do not use desktop Computer Use for playtests. Run scripted end-to-end acceptance and active exploratory play through the browser. A scripted pass verifies the scenarios it covers. Continue active play for the experience and feedback assessment.

## Supported devices

Keep a nonempty, duplicate-free `supportedDevices` array in each game's root
`engine.project.json`. Use the game's declared release targets to select the
required client checks for every playable game task or client build.

| Config value | Required browser coverage |
| --- | --- |
| `windows`, `macos`, `linux`, `desktop-web` | Desktop viewport with keyboard and mouse |
| `android`, `ios`, `mobile-web` | Mobile viewport with browser touch input |

For example, [`windows`, `android`] requires both modes. [`windows`] requires
desktop testing only. A shared browser run may cover multiple targets with the
same profile. Record which targets it covers and run separate checks for any
target-specific browser, package, or behavior in scope. Derive the test matrix
before writing or running acceptance scenarios. Add the declaration for new
projects and populate it for existing projects from their documented targets.
If the target cannot be established, report coverage as unconfigured and keep
any existing required acceptance checks.

Run the compiled web client in desktop Chromium and in a touch-enabled browser
profile as applicable. Use Chrome DevTools Device Mode for interactive checks
and a touch-enabled Playwright context for scripted checks. Exercise the core
flow and changed behavior with each required input mode. Use browser touch
events for mobile, including taps, holds, drags, and simultaneous inputs where
the game requires them and the test environment supports them. Record missing
gesture coverage explicitly. A narrow viewport alone does not exercise touch.

Routine browser checks need no OS emulator. Smoke-test the packaged Electron app
when verifying a desktop package. For a mobile package, verify installation,
launch, and package-specific behavior on a device or an Android Emulator or
Xcode Simulator. Before a mobile release, play on a physical device for each
supported mobile OS to check touch ergonomics, gestures, audio, and performance.
Record the build, configured targets, test environment, input method,
emulated or physical status, and pass, fail, or untested result for each target.
Browser emulation evidence covers the browser profile used.

### Interactive mobile preview

For a game that declares a mobile target, offer a playable preview of the
current compiled client. Open the game in a visible Chrome tab, enable the
DevTools Device Toolbar, and select a handset profile and orientation that
match the target and the game layout. Hand over the tab with the touch controls
visible, and share the preview URL, selected profile, and any controls needed
to start. Keep the preview running for the developer to try. If the developer
needs to open Chrome locally, share the reachable URL and the Device Toolbar
steps.

When the developer requests a preview of the installed mobile app, launch the
built package in Android Emulator for Android or Xcode Simulator for iOS on a
Mac, when the target toolchain is available. The browser device preview is
available for the web client and uses the same touch mode as routine testing.

## Session plan

There is no session-duration requirement or cap. Write scenario goals first and continue until each has either been demonstrated or produced a reproducible blocked outcome for review. Deadlock watchdogs on individual operations fail the scenario; they do not mark a session complete. Start a fresh authored world with generation disabled, normal starter resources and normal inputs. Never teleport, grant resources, accelerate time or mutate the save during the playtest. Separately label any fixture-assisted regression tests. Leave the user's existing world untouched.

Cover learning the controls and objective, earning resources, spending resources, using the main gameplay system, recovering from mistakes, and reaching a meaningful next step. Include the changed feature and adjacent systems. For Automation: mine an outcrop, place/cancel machines, fuel a generator, inspect production, research, explore/excavate and return. Rotate additional views and co-op/reconnect across iterations. Run each required input mode on every playable iteration and name omitted coverage.

Use browser keyboard, mouse or touch input for the required modes in the compiled client. Keep the session active rather than padding it with idle time. Capture video, periodic screenshots, timestamped inputs, player positions, resource/progression changes, rejected actions and browser errors. Stop early for crashes or lost saves and report the actual duration as incomplete. Never convert a failed session into a passing report.

## Review and evidence

### Required experience review

Review exploration, world interaction, UI interaction and action feedback separately. For exploration, judge whether the destination, usable terrain, resource discovery and return route are visually understandable. For world interaction, verify the highlighted/selected target matches what the action affects. For UI, assess readable labels, hierarchy, button states, amount of text, menu interruption and whether the next step can be discovered without repository knowledge.

For each important action, record a feedback matrix: input → intended target → immediate acknowledgement → visible result → next-step guidance → evidence → verdict. Cover walking/jumping, mining/digging, construction/cancellation, loading/production/collection, research and one rejected action. A changed database value alone is insufficient. Examine animation/highlighting, progress indicators, resource deltas, world changes, messages and failure explanations. Distinguish feedback absent in an observed recording from feedback not assessed. Observe message duration in a recording or timed samples; a single screenshot cannot prove responsiveness or animation quality.

Capture before/after screenshots of these action transitions, including failure and recovery, not only milestones. The reviewer must open the images and identify specific good/bad elements, reproduce steps, assign priority and propose an improvement with a verification criterion. Do not call UI simplicity or visual feedback accepted solely because buttons were clicked successfully. Every final report needs this qualitative review and explicit untested items; completion of the timer alone is never enough.

Each report records build/source fingerprint, session duration, environment, goals, scenario outcomes, evidence locations, findings with severity and reproducible steps, and the next iteration's tasks. Distinguish observed failures, suspected causes and design judgments. Do not infer fun, audio quality or human learnability from automated assertions. Inspect screenshots/video and describe the limits of headless testing. Audio needs listening feedback; automated cadence checks alone cannot judge its sound.

Priorities: P0 crash/data loss; P1 blocked core loop or misleading interaction; P2 friction/readability; P3 polish. Fix one coherent group from the report, then repeat acceptance and a coverage-based playtest covering the fixes. Link the second report to the first, compare outcomes and carry unresolved findings forward. A scripted completion is evidence, not an automatic release approval.

## Automation commands

From `games/infinite-automation/`, `npm run iterate` runs tests/build/acceptance then the coverage runner. Use `node ../../engine/scripts/playtest-automation.mjs --round frontier-review` for an already verified build. No `--minutes` option is accepted. Reports keep actual duration only as diagnostic evidence. Review and update the game handoff after each round.
## Aesthetic gate

Open screenshots of the supported client layouts and the views and interactions relevant to the review. Aesthetics are a required category: assess silhouette/readability, palette/material coherence, foreground/background contrast, camera framing, texture repetition, typography, spacing and clutter. Rate each as strong, adequate or needs work with a named image and concrete next change. These are reviewer judgments, not automatic aesthetic scores or human enjoyment measurements. Rendering success is not aesthetic acceptance. Save a before/after contact sheet when useful.

For video evidence, see [Recording gameplay](RECORDING.md) for tab, canvas and fixed-rate capture.
