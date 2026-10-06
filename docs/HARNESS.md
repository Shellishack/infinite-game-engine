# Host harness bridge

The new games never select vendors or send browser-side credentials. A host can connect a harness process through `INFINITE_HARNESS_EXECUTABLE`, JSON-array `INFINITE_HARNESS_ARGS`, and comma-separated `INFINITE_HARNESS_CAPABILITIES`. Only configure roles the process actually supports. Generation is disabled in each new world until the host enables it in Settings.

The engine spawns the executable without a shell. It sends one JSON line to standard input:

```json
{"version":1,"skill":"bounded game instructions","context":{"game":"infinite-homestead","target":"expedition-3","seed":"...","style":"watercolor","roles":["content"],"state":{"schema":"..."}}}
```

The process must emit exactly one JSON object on standard output and exit successfully. Diagnostics go to standard error. A content response follows the supplied game schema. An asset response has this shape:

```json
{"palette":["#264b45","#91b27a","#dfbe72","#719ca5"],"license":"original, owned by the host","resources":[{"role":"image","base64":"PNG_BYTES_IN_BASE64","views":["2d","2.5d","3d"]}]}
```

Supported media roles are image, sprite, model, animation, music, sound. The accepted v1 codecs are PNG, GLB 2 with embedded resources, and PCM WAV. Sprites supply `frames` and animations supply `rig: "infinite-humanoid-v1"`. Engine validation checks decoding/signatures, dimensions, sprite layout, bounded model counts, external references, audio encoding/duration, and aggregate byte limits. Clients verify resource hashes before use.

The bridge does not itself provide generation models. Connect your existing harness or a host-owned wrapper implementing this protocol. No unverified Codex transport code, Pokémon code, or vendor API contract is copied. Existing Novel/Tower Defense OpenRouter behavior remains available through the legacy entry point.

Jobs use immutable input, deduplicate matching pending requests, run at bounded concurrency, and reject stale publications. Assets are content-addressed files. A replacement becomes a preview before acceptance, with rollback history. Pending jobs are marked interrupted on server restart. Retry is explicit. Limits currently cover execution time (180 seconds), job count (30 per world), and output bytes; provider-specific spending limits must be enforced by the connected harness.

The v1 presentation mapping uses a generated image as ground texture, a sprite as a generic object representation, a model as a non-colliding scene prop, and animation embedded in a compatible GLB. Packs do not yet support per-object semantic art mappings or retargeting arbitrary rigs. Original symbols and primitive meshes remain the fallback.

Host opt-in frontier preparation queues one content region ahead when connected players reach the last prepared region. It respects the same capability and job-count limits. Sprite sheets animate their declared frames; sound resources play on player actions and music loops only after the player enables audio.

If no process executable is configured, structured content can use the existing engine OpenRouter harness via OPENROUTER_API_KEY and INFINITE_GENERATION_MODEL. That adapter advertises content only. It forwards cancellation signals and still requires the host to enable generation. The game-specific SKILL.md file is included in every request.
