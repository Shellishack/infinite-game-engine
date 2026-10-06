# Player vibe alignment and optional onboarding

Status: proposed engine design. No onboarding, preference learning, or personalization service is implemented yet.

## Goal

Generate an experience that fits both **how the player wants to play** and **how they want the experience to feel**. A player might enjoy demanding action yesterday and want something gentle today. The engine should learn useful preferences without treating them as permanent or requiring a questionnaire before play.

The game begins with a **seed: a human-readable prompt**. Onboarding can draft or refine that prompt; the world brief is its approved interpretation against supported gameplay capabilities and preferences. See [the seed plan](seed-plan.md). A player-authored seed can also be used directly without completing onboarding.

## Gameplay type and vibe are separate

- **Gameplay type** defines the mechanics and interaction structure: creature-catching RPG, roguelike, survival, RPG, or interactive novel.
- **Vibe** describes the desired experience: relaxing, energetic, tense, comforting, romantic, playful, mysterious, or emotionally engaging. It also includes pacing, presentation, and how much pressure the player wants.
- **World** is the persistent game experience created using a gameplay type, a vibe brief, and the history of that particular adventure.

A gameplay type can support several vibes. An RPG could be a gentle exploration adventure, a fast combat campaign, or a relationship-focused story. An interactive novel could be a comforting romance or a tense mystery.

Otome games are a useful reference for a player who enjoys romance, character relationships, attractive presentation, and emotionally rewarding scenes. Treat the reference as a starting point for asking what they enjoy; it does not automatically specify every preference. Likewise, “pleasing” could mean beautiful art, warm relationships, satisfying progression, or low frustration.

## Proposed onboarding experience

Offer an optional **Make this world yours** flow when creating a world. Players can skip it, answer only one part, or return to it later in settings. Aim for a useful result in under a minute; extended questions are optional.

1. **Choose a gameplay type.** Let the player select a format or ask for a suggestion. Suggestions must stay within supported engine capabilities.
2. **What are you in the mood for today?** Offer selectable examples such as Chill & cozy, Action & adrenaline, Romance & connection, Mystery & discovery, and Surprise me. Allow combinations and an optional free-text answer. These are starting presets, not fixed categories.
3. **Which games do you love?** Let the player search for or type a few favorite titles. Optionally ask what they liked: combat, characters, relationships, exploration, atmosphere, art, music, challenge, or something else. No minimum number of titles is required.
4. **What have you played recently?** Accept optional titles and a follow-up such as “More like this,” “Something different,” or “Just providing context.” Recent play alone does not establish enjoyment or desired similarity.
5. **Anything to tune?** Offer optional preferences for challenge, session length, dialogue depth, visual/audio tone, and things the player wants less of. Keep advanced controls collapsed.
6. **Review your world brief.** Show a short, editable summary: “A gentle exploration RPG with warm companions, slow pacing, light romance, and little combat.” Let the player adjust it, reroll the suggestion, or start the world.

Favorites and recent games are entered manually in the first version. Connected game-library/history imports are a possible later feature and require a separate opt-in. Reviewing or editing the form must not enqueue world generation; starting the world initiates generation under the engine's normal usage controls.

### Skip and partial-answer behavior

- Skipping uses the selected gameplay type's documented defaults. Do not fabricate a learned profile.
- Answered fields guide the brief; unanswered fields remain unspecified or use explicit defaults.
- Unknown game titles are accepted as text. Ask what the player likes about them rather than inventing knowledge about their mechanics or tone.
- A player who wants only a one-off mood change can apply it to this world/session without saving it as a general preference.

## Preference model

Keep three distinct layers:

| Layer | Purpose | Examples |
| --- | --- | --- |
| Player profile | Editable preferences carried across worlds, when the player chooses to save them | Favorite games, enjoyed aspects, usual dialogue depth |
| Session intent | What the player wants now; overrides general preferences | Chill today, less combat, short session, more romance |
| World brief | A versioned, supported generation contract for this adventure | Exploration RPG, low pressure, warm cast, gentle soundtrack |

Represent vibe with independent dimensions rather than one label:

- Pace: slow and reflective through fast and eventful.
- Pressure: forgiving through demanding; separately track combat intensity and difficulty.
- Emotional tone: comforting, comedic, dramatic, tense, romantic, and other explicit descriptors.
- Social focus: solitude, companionship, relationships, rivalry, or cooperation.
- Narrative focus: light context through dialogue-rich character stories.
- Presentation: visual style, atmosphere, music energy, and voice style.
- Session shape: desired duration, frequency of interruptions, and opportunities to pause.

Multiple tones can coexist. Store each preference with its source (`explicit`, `reference-derived`, or `feedback-derived`), confidence, scope, and last update. Keep user-authored limits separate from soft preferences. A confidence value expresses uncertainty in an inference, not the strength of a player's explicit choice.

Use this priority when preferences conflict: explicit limits, current session choices, approved world brief, saved preferences, inferred preferences, then gameplay defaults. If the selected gameplay type cannot fulfill a request, explain the limitation before generation and offer a supported adjustment. For example, a combat-only adapter cannot promise a combat-free world.

## Turn onboarding into generation context

1. Normalize the supplied answers and references into a draft preference profile. Use game references to describe desired qualities, not to reproduce a referenced game's characters or assets.
2. Resolve the current session intent against saved preferences and the selected gameplay adapter's declared capabilities.
3. Produce a human-readable brief and a structured specification. The player reviews the brief before creating the world.
4. Persist an immutable brief revision with the world. Every generation job receives that revision alongside the world's current snapshot and the relevant skill contract.
5. Generate content, validate it against gameplay rules and the brief, then cache and buffer accepted artifacts for the client.
6. Record which brief and skill versions produced each artifact so later changes remain explainable and reproducible where the provider supports it.

The engine should expose a shared vibe contract. Each gameplay adapter translates it into supported controls: encounter density, pacing of rewards, environmental tone, NPC dialogue, relationship emphasis, scene composition, or audio direction. The AI proposes within these controls; it does not bypass authoritative game rules. Presentation preferences apply only to asset/plugin capabilities that actually exist.

Cache and job identities must include the world identity, relevant context, brief revision, and skill/model versions. A resource made for another player or an older brief must not silently satisfy a new personalized request. Completed, visited content remains stable. If the brief changes, cancel or mark incompatible queued work as stale and regenerate only unpublished content as needed.

## Learn during play without locking in a personality

- Provide a lightweight **Tune the vibe** control: more relaxed, more action, more character moments, less dialogue, or free text.
- Occasionally offer optional feedback at natural breaks: “Was that the kind of adventure you wanted?” Avoid interrupting active play with repeated surveys.
- Prefer explicit feedback. Spending time on combat or dialogue can have many explanations and is weak evidence by itself.
- Offer ongoing behavioral preference learning as an optional setting. Record only the coarse signals needed for it and let players inspect, correct, reset, or disable learned preferences.
- Apply direct session adjustments to future content at a safe boundary. Ask before promoting an inferred change into a lasting preference.
- Preserve world continuity. A warmer mood can affect future dialogue and encounters without rewriting established characters, visited maps, or prior events. Larger changes can start a new world or branch.

The desired outcome is a better match to player intent, not simply longer sessions. The same person should be able to choose very different experiences on different days.

## Single player and multiplayer

Single player uses the player's approved world brief. A shared world needs one agreed brief for shared content; do not independently generate incompatible versions of the same location for different players.

Let a host propose the shared vibe and invited players optionally contribute preferences. Show the resulting shared brief. Resolve conflicting explicit limits before starting instead of silently averaging them. Personal presentation settings can remain local when they do not change shared rules or state. Guests do not need to expose their raw favorite/recent-game lists to the host.

## Storage and data flow

Store the optional profile separately from world saves; worlds retain their own approved brief revisions. Support editing and deleting the profile without deleting worlds. Explain that resetting a profile changes future personalization, not already-created story content.

The first implementation should work with local persistence and no account requirement. If a remote model is used, send only the answers or derived brief needed for that operation and explain that data flow before submission. Raw game-history lists should not be sent with every generation job. Hosted profile sync and connected-library imports are later work.

## Implementation milestones

1. **Contracts and fixtures:** define `PlayerPreferenceProfile`, `SessionIntent`, `WorldBrief`, preference provenance, and gameplay-adapter capabilities. Create example briefs for chill, action, and relationship-focused versions of a supported gameplay type.
2. **Optional onboarding UI:** implement skip, partial answers, favorite/recent game entry, mood presets, review/edit, and local persistence. Use deterministic brief fixtures initially.
3. **Harness integration:** use a capable AI harness to interpret references and produce a constrained brief; connect the approved brief to generation jobs, validators, and cache identity.
4. **In-play tuning:** add explicit feedback, versioned brief updates, queued-work invalidation, and optional preference learning.
5. **Shared-world alignment:** add host proposals, guest contributions, and agreement on the shared brief. Consider hosted sync and library imports only after the local flow works.

## Acceptance criteria

- A player can skip onboarding and start with known defaults, or supply any subset of answers.
- The same gameplay type can produce meaningfully different chill, action, and relationship-focused briefs when supported.
- Today's explicit request wins over favorite-game inferences; recent play is not assumed to be a recommendation request.
- The player can review, edit, save, or keep preferences session-only before generation starts.
- Unsupported combinations are explained rather than promised; model output stays within validated gameplay capabilities.
- Brief changes affect future generation without changing visited content or reusing incompatible cached artifacts.
- Multiplayer uses one shared world brief and preserves authoritative shared state.
- Players can correct or reset preferences and turn off optional learning.

## Decisions to resolve during implementation

- Which gameplay adapter provides the first end-to-end personalization example?
- Which vibe dimensions can it meaningfully support, and which need future plugins?
- Should the initial favorite-game selector use a small curated catalog, free text, or both?
- What bounded feedback signals improve the match to player intent enough to justify optional learning?
