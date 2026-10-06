# Engine-level AI harness settings

Status: planning only. No settings UI, provider integration, model calls, or runtime behavior is implemented by this document.

## Goal and ownership

Give the shared engine configurable AI capabilities, much as an engine exposes visual or audio settings. Features can be enabled or disabled, decision backends can be selected, and model/reasoning preferences can be adjusted centrally.

**All of this belongs underneath the engine's AI harness abstraction.** A gameplay project requests a supported operation, such as choosing an NPC intention or preparing the next region. It does not select vendors, interpret model-specific reasoning parameters, manage credentials, or duplicate provider settings in its own menus.

The shared engine owns an advanced **Engine settings → AI harness** panel and its configuration API. Normal gameplay and onboarding can use engine defaults. Provider names and tuning controls stay out of ordinary game flows; opening advanced engine settings is the explicit way to inspect or change them.

## Keep the concepts separate

| Concern | Meaning | Owner |
| --- | --- | --- |
| Seed | The prompt that initializes the game | Player intent and world initialization |
| Gameplay type | Mechanics and supported actions | Gameplay adapter |
| Vibe | The pace, tone, and experience the player wants | Optional onboarding and approved world brief |
| Harness settings | How the engine performs AI work | Shared engine |
| Authoritative state | What actually happened and which actions are legal | Game runtime |

Increasing reasoning effort does not automatically increase game difficulty. Selecting a faster model does not mean selecting an action-oriented vibe. Harness configuration changes how the approved game intent is served, not what the player asked to play.

## Decision-model candidate: GEV / likely Jev

The request calls the classification model **GEV**. A likely match is **Jev**, which TypeSafe describes as a model for structured decisions rather than generated text. Its official launch article also describes a game demonstration using structured game state. This is a candidate identification, not confirmation that the user meant that exact product. [TypeSafe's official introduction](https://typesafe.ai/blog/introducing-system-one-models-and-jev), reviewed September 23, 2026.

Plan a generic **specialized decision model** adapter so the architecture does not depend on that identification. Confirm the provider, model identifier, API, available access, and capability contract before implementation. A specialized classifier is one possible backend for decisions; an LLM producing a validated structured answer is another. Neither replaces the fully functional harness needed to run the game's generation skills.

Do not treat structured output or a confidence score as proof that a decision is correct. Evaluate suitability on our actual game decisions before enabling a specialized backend by default. No latency, cost, or accuracy guarantees are assumed here.

## Proposed settings

The table describes intended semantics, not fixed API names or final defaults.

| Setting | Proposed choices | Effect |
| --- | --- | --- |
| AI features | Enabled / disabled | Master control for model-backed work. Disabling it stops new AI requests; cached content and supported deterministic behavior remain usable. |
| Content generation | On / off | Whether the harness may prepare new maps, scenes, characters, and other supported content. |
| AI-assisted game decisions | On / off | Whether eligible decisions may be sent to a decision model or LLM. Turning this off uses the adapter's explicit fallback policy. |
| Specialized decision model | Enabled / disabled | Whether the candidate GEV/Jev-style backend is eligible for routing. Its availability is checked separately. |
| Decision backend | Automatic / specialized model / LLM / deterministic rules | The policy for bounded choices and classifications. An explicit choice must not silently turn into an unrelated backend. |
| Model selection | Engine default or a supported model per role | Separate choices for content generation, planning, dialogue, and structured decisions. One global model may supply defaults, but cannot be assumed suitable for every role. |
| Reasoning effort | Automatic or provider-supported levels | Role-specific reasoning configuration. Show only meaningful choices for the selected model. |
| Optional multi-step planning | On / off, when supported | Whether a task may use an additional planning stage. Turning it off must not bypass required validation or required skill steps. |
| Optional memory summarization | On / off, when supported | Whether models summarize context for future jobs. Persistent authoritative history is retained regardless of this toggle. |
| Prefetch and concurrency | Bounded depth and number of active jobs | How far ahead content is prepared and how much work may run at once. |
| Request budgets | Time, token/output, retry, and spending limits where supported | Bound each role's work and the total session workload. Concrete limits follow measurements. |
| Fallback policy | Allowed alternatives or no automatic fallback | Whether failures or uncertain decisions may use another eligible backend within the same budget. |
| Diagnostics | Off / basic / detailed | Engine-visible operational information, with private context and credentials excluded by default. |

Feature toggles express permission to use a capability; they do not assert that a model is connected or that a gameplay adapter supports it. Display unavailable controls with a useful reason. Enabling a feature should not itself make paid requests or launch generation.

Proposed first defaults: engine-managed model choices, automatic reasoning, and optional experimental decision backends disabled until configured and evaluated. These are proposals to validate during implementation, not a commitment to a particular vendor or model.

## Reasoning and model compatibility

- Maintain a provider capability registry: supported roles, input/output forms, reasoning controls, and relevant limits.
- Translate engine-level reasoning choices into documented provider parameters. Providers may expose levels, budgets, or no reasoning control at all; do not invent equivalent settings.
- A classification backend may have no adjustable reasoning level. Disable that control for its role while retaining a separate setting for LLM planning or generation.
- Validate configuration before applying it. An unsupported model/role or reasoning combination should leave the last valid configuration intact and explain the issue in engine settings.
- Model selection must preserve the required harness tools and skill capabilities. A model endpoint alone is not a replacement for orchestration, state access, validation, and job handling.
- Keep routing behind an adapter boundary. OpenRouter remains the initial routing direction for supported models; do not assume every specialized decision API is available through it or uses the same protocol.

## A common decision contract

Gameplay adapters declare decision points, not provider calls. Each request supplies:

- A decision purpose and bounded snapshot of relevant state.
- The allowed options or typed result schema.
- Preconditions, the state revision, and an expiry/deadline.
- An explicit deterministic fallback or an explicit “no decision available” behavior.
- Whether this task is eligible for AI and which capability it requires.

The engine resolves effective settings, selects an eligible backend, validates the answer, then rechecks the current world's preconditions before applying an intention. Reject responses that are late, stale, outside the allowed choices, or no longer legal.

For example, a parkour catcher may choose among `continue patrol`, `investigate sound`, and `move to an allowed interception point`. The selected model proposes an intention. Collision, movement, visibility, capture, and vehicle access stay in runtime code. A game can use the same decision contract with a specialized classifier, an LLM, or the declared rules-based policy.

## Keep gameplay responsive

AI decisions run asynchronously at suitable decision boundaries, not inside the rendering or physics loop. Continue the current valid behavior or a declared fallback while a request is pending.

Use bounded context, minimum decision intervals, request deduplication, and state-aware caching where appropriate. Do not reuse an answer merely because its prompt text matches; actor identity, allowed choices, relevant state, and expiry matter.

Test uncertain outcomes, invalid outputs, rate limits, timeouts, and provider loss. Confidence thresholds are decision-specific; a specialized model's confidence and an LLM's self-reported confidence are not automatically comparable. Fallback/escalation must respect the original deadline and session budget and must never loop indefinitely.

## Settings scope and changes during play

- Engine defaults are shared across gameplay projects, with named engine profiles available later if useful.
- A world/session may reference an engine profile. The gameplay adapter cannot silently override it to enable features, raise spending, or select a provider.
- In multiplayer, the authoritative host applies shared-world harness settings. Guest preferences cannot independently alter AI behavior or trigger host-funded model calls.
- Snapshot the effective configuration revision on each job. Record the actual model, reasoning configuration, and fallback path used for diagnostics and provenance.
- Apply normal model/reasoning changes to new jobs at a safe boundary. Do not reinterpret a request midway through its execution.
- Turning a feature off immediately blocks new affected requests. Cancel queued work; cancel in-flight calls where possible and discard results that are no longer permitted. Explain that work already sent may still consume provider usage.
- Preserve already-published assets, saved history, and world identity. Changing a model is not a request to regenerate the world or rewrite the seed.

Previously validated content may remain usable after a model change. Newly generated candidates must carry configuration provenance, and decision caches must be invalidated when the effective backend or relevant decision policy changes. Cache reuse should be explicit and compatible with the job's content and freshness requirements.

## Meaning of disabled features

Turning off AI assistance does not make every generative game fully playable offline. Each adapter must declare what remains available:

- Deterministic decisions can continue only where an implemented fallback exists.
- Previously generated and cached regions/scenes can remain available.
- A boundary requiring new generation should offer a clear wait/re-enable/return choice, rather than fabricate content or hang.
- Required validation, authoritative saves, and gameplay rule enforcement are never optional AI features.

A useful engine settings panel shows these consequences before applying a change that interrupts active play. This keeps the meaning of “off” consistent without forcing individual games to expose provider-specific controls.

## Configuration persistence and diagnostics

Store versioned harness configuration in the engine's configuration layer, independently from seed prompts and optional player preference profiles. Store credentials as engine/provider secret references, not in browser bundles, world exports, or shared seeds.

Diagnostics should explain which capability was requested, which model actually handled it, whether a fallback ran, latency/usage where available, validation outcome, and whether the result was applied. They should not imply that a request is running on a preferred model when the engine substituted another one.

The first implementation should work with local engine configuration. Hosted account policy and subscription constraints can later limit eligible capabilities, but should use the same effective-settings resolver rather than a second per-game configuration system.

## Implementation milestones

1. Define the settings schema, role/capability registry, configuration revisions, and effective-settings resolver.
2. Define a provider-neutral decision contract and deterministic fallback fixtures using one gameplay adapter.
3. Add the shared engine settings surface with feature toggles, per-role model selection, supported reasoning controls, and clear unavailable states.
4. Integrate an LLM-backed decision adapter, then evaluate the confirmed specialized-model candidate through the same contract.
5. Add asynchronous scheduling, stale-result rejection, bounded escalation, and recorded usage/latency.
6. Verify settings changes, disabled behavior, persistence, and host authority in a shared session.

## Acceptance criteria

- A capability can be switched on/off from engine settings without editing or duplicating individual game menus.
- A gameplay decision can use supported alternative backends through the same game-facing contract.
- Model and reasoning selection reflect actual provider capabilities and effective settings.
- A model cannot override legal-action checks or apply a decision to stale state.
- Turning a capability off prevents new calls and disallowed late results from taking effect.
- Cached play and deterministic fallbacks behave as declared, with clear boundaries where AI is required.
- Host-owned settings govern shared multiplayer state and generation usage.
- Seeds, vibe preferences, saved worlds, and harness configuration remain distinct.

## Open decisions before implementation

- Confirm whether “GEV” refers to TypeSafe Jev or another model.
- Choose the first decision point to evaluate and the behavior that runs when AI is disabled.
- Measure role-specific latency and quality before deciding defaults, confidence thresholds, or reasoning presets.
- Decide which controls belong in the basic engine panel versus its advanced section, while keeping all provider-specific configuration at the engine level.
