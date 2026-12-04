# Game sound effects and background music

Use existing licensed assets or a dedicated sound-effect generation model. Never have an LLM hand-write WAV sample arrays, oscillator/noise recipes, procedural synthesis scripts or equivalent WebAudio synthesis as a substitute for producing requested SFX. Writing prose prompts, download/import helpers and playback/mix code is appropriate. Editing, trimming, fading, transcoding and mixing existing licensed/model-produced audio with established audio tools is also appropriate; the input media must remain traceable. Do not relabel a handmade waveform as model-generated or a recording.

## Button and gameplay cues

Give every actionable button an activation sound across the home screen, menus, settings, dialogs and in-game HUD. Bind it to the shared activation path so keyboard, mouse and touch produce one cue per activation. Reuse a small sound palette and give important decisions distinct cues. Keep sounds aligned with visible feedback and distinguish a press from the result of an action that can fail or take time.

| Player action or result | Sound ideas |
| --- | --- |
| Press a standard button or switch a tab | Soft click, wood tap, felt tick |
| Confirm, buy, save, or apply a setting | Muted chime, latch, soft chord |
| Go back, close, or cancel | Paper flick, short sweep, muted tap |
| Attempt an action that is blocked | Low thunk, dry rattle, short descending tone |
| Pick up an item or collect a reward | Coin clink, cloth rustle, glass ping |
| Place, craft, break, or interact with an object | Wood knock, clay clack, metal scrape, mechanical snap |
| Land, take damage, or reach a milestone | Surface-specific thud, dull impact, short flourish |

Prioritize moments where sound tells the player that their input registered, an action succeeded or failed, or the world changed. Time a button cue to activation and a result cue to the actual outcome. Reuse a cue when those moments coincide. Rate-limit rapidly repeated sounds and keep critical confirmations and warnings audible during busy play.

## Starter background music

Start with a low-key, instrumental chill lo-fi loop when it fits the game's setting and pace. Describe the groove, instruments, texture and intended scene. For a quiet workshop, try “a seamless instrumental loop with a brushed drum groove, warm Rhodes chords, soft bass, subtle tape texture and space between phrases.” For a woodland game, use soft guitar, felt piano or hand percussion. Choose a different musical treatment when the game's theme or pace calls for it.

Use a licensed track or a dedicated music model and record the source and usage rights. Listen through the loop seam and mix the music beneath button, action and warning cues. Check that music and effects respond independently to their volume or mute controls where the game provides them.

## Choose a source for the actual sound

Search asset libraries first when common recordings fit the game. Useful starting points include [Kenney Audio](https://kenney.nl/assets/category:Audio), individual [OpenGameArt sound-effect pages](https://opengameart.org/art-search-advanced?field_art_type_tid%5B%5D=13), and [Freesound](https://freesound.org/). Inspect the exact item's license and authorship; a host or search result does not confer one blanket license. Prefer CC0 when its quality fits; retain required attribution for CC-BY, and do not quietly use NC assets for a commercial-distributable game. Keep creator, item page, actual file, license, retrieval date and source hash with the project. Bundle credits with offline packages.

For custom missing sounds, use a dedicated generator such as [ElevenLabs Sound Effects](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert) through an available authorized API/tool. Check current [output rights](https://help.elevenlabs.io/hc/en-us/articles/13313564601361-Can-I-publish-the-content-I-generate-on-the-platform) and the account plan before generation: the documented free-plan output has non-commercial limits, so free access is not equivalent to an unrestricted asset. Keep model/version, prompt, generation parameters, chosen take and applicable license. Do not provision a paid service or spend unapproved credits. If generation is unavailable, use suitable licensed assets; if neither source is available, disclose the gap rather than manufacture waveform code.

Prompts should name the action, material/source, environment, distance, duration, attack/tail and exclusions. Example: “One dry single-action revolver shot outdoors in a Western town; sharp mechanical attack, short natural reflection tail, no speech, no music, no automatic burst.” Generate/select several takes when supported, listen before accepting, and compare against the actual game scene. Do not assume a particular vendor is always better than recordings.

## Integrate and assess

Define event roles first: player weapon identity, quieter allied fire, distinct reload start/completion, placement/handling, impacts, creature vocals, explosions and rewards. Avoid modern automatic fire for an old-West carbine merely because both are guns. Match levels using audio tools and the runtime mix; preserve transient punch, limit simultaneous voices and prevent vocal/UI repetition from masking combat. Keep reload timing intelligible without gratuitous pitch shifts. Preserve gesture unlock, saved mute/volume and platform resume behavior.

Validate source/output hashes, actual packaged resources, fetch/decode errors and event playback through normal controls. Check silence, clipping, leading delay, truncation and crowded combat with audio analysis; numerical checks do not replace listening. Clearly separate assets bundled, sources decoded/scheduled, audio actually heard on a named platform, and human judgment of quality. Let the developer preview isolated clips and the in-game mix when agent listening is unavailable.

Listen to a representative button from each UI surface and confirm coverage of every actionable button. Exercise successful, blocked and repeated gameplay actions with music running. Check timing, duplicate triggers and whether the cues are distinguishable at normal volume.

## Deadledger correction

The first implementation created hand-written noise/oscillator WAVs and verified decode/scheduling. The developer rejected their sound quality and explicitly prohibited that approach. The correction sources firearm field recordings, mechanical handling, zombie vocals and externally authored effects from CC0 packs; source originals, license declarations, cuts and output hashes are retained. FFmpeg edits source media; it does not synthesize replacement sounds. Dedicated-model generation is a documented option, not a claimed step in that correction. The earlier decoding pass proved function, not satisfactory audio quality. Future skill users should not repeat this fallback when a recording or audio model is needed.

## Western combat v2 lessons
For a gun-heavy Western game, preserve actual firearm transients and natural tails; do not cut every recording down to a UI-like pop or run ordinary single shots through a low-threshold heavy limiter. Use actual different takes, audible but quieter allied fire, spatial enemy fire, source-specific monster voices and modest creature ducking during player shots. Keep priority/voice budgets so crowds do not evict the player's report or reload handling.

Emit typed committed attack and killed/identity metadata from authoritative actions. Do not infer NPC attacks from animation alone, and distinguish windup warnings from fire/pounce/slam/spit impacts. Reload sound should follow the simulation presentation's open/eject/cartridge/close phases, including multiple inserted cartridges between snapshots; a fixed-length full reload recording is wrong after speed upgrades. Cancel both pending decodes and playing reload voices on pause/switch/finish. Let the final shot's natural tail finish at upgrade/victory transitions rather than dropping it before the asynchronous playback callback.

Keep versioned public filenames, original/source/output hashes, licenses and bundled credits. Distinguish decoding/scheduling/onset/peak analysis from listening. Offer isolated audition clips when agent hearing is unavailable; never claim acoustic quality from a diagnostic play counter. Offline/mobile package checks must inspect the actual rebuilt payload; source changes alone do not update existing installers.

Reload phase events now come from the authoritative simulation clock, not client render snapshots. Source/eject/each-cartridge/close markers are stored for replay-safe saves; cached playback starts synchronously so a finish event cannot invalidate cues before their callback runs. Pause/switch still cancel pending and playing reload sounds. This correction follows a real-control trace missing the client-derived eject/close cues.

## Verify recording perspective before selecting a take

Inspect the actual file's embedded comment/BWF metadata and the creator's notes for distance, microphone position, environment and firearm identity. A folder named “revolver” is insufficient evidence of a close player-weapon report. Reject mid/far takes when the game calls for nearby dry gunfire; raising volume or adding bass cannot replace the missing direct sound. Preserve unknown model/calibre as unknown rather than inventing historical authenticity.

Deadledger's v2 handgun files explicitly said “mid distance”; its basic weapon used a .22 Single Six. Those selections contradicted the close Western direction despite passing decode and peak checks. The next correction used distinct shots from a licensed recording described by its creator as captured at two metres, with shorter reflection tails and no generic rifle-cycle/close cue layered onto handgun shots. Keep player fire separate from quieter spatial ally rifles. Exact sound quality still requires audition; “real recording” alone does not establish the desired cinematic character.

Analyse the final cropped/filtered output with sufficient headroom. FFmpeg `volumedetect` converts to signed16-bit samples, so float-domain overshoots can be clipped before measurement. Pre-attenuate the measurement path and compensate mathematically, or use a float-capable peak measurement, then verify the emitted file. Preserve the initial transient and normal pitch; do not silently substitute a tiny pop or a long environmental tail. Record whether the acquired asset is an original lossless file or a public compressed preview, with its exact URL, license and hash.

Human audition selection outranks a successful metadata/peak check. Deadledger's developer rejected the close-recording treatment too, then chose existing finished effects and a completion hammer-cock. Import the chosen payload unchanged unless edits are requested, record sample-to-bank mapping, and verify its original/output hashes. Tie completion foley to the committed loaded/ready event after ammo restoration, rather than an earlier closing-animation phase. For CC-BY effects, expose the author/licence in a readable game credit and include it offline.
