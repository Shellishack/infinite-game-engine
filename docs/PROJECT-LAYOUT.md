# Skill-authored game projects

The Infinite Games authoring interface is a set of engine skills and developer tools. A skill takes the designer's prompt, writes the game's design contract and implementation, prepares starter chunks/art, and builds a playable runtime that embeds shared engine libraries.

Preferred new-project layout, comparable to Infinite Pokémon:

```text
gameplay.md                 Core gameplay and generation boundaries
engine.project.json         Entry points, content contract and bootstrap chunks
package.json
game/
  engine/                   Game-owned rules, reducers, systems and validators
  client/                   Playable scenes, controls, HUD and renderer bindings
  server/                   Host startup and game integration
  shared/                   Game-specific cross-platform schemas and vocabulary
  assets/                   Source art, manifests and import provenance
skills/                     This game's generation skills
content/chunks/             Pre-generated content templates
.bootstrap/game-package.json
```

Projects may preserve an established equivalent layout (`app/`, `game/definition.js`, `server.js`, `public/assets/`). The bootstrap descriptor disambiguates entry points; do not move independent projects together or copy assets without checking ownership.

Engine skills live only in `engine/skills/`: editor, runtime, community, playtest, independent-review dispatcher, Game Critics specialist and the shared entry skill. They are tools for creating/running/reviewing game projects. A project's root `gameplay.md` belongs to its designer and must not be replaced with an engine skill file. Playtest captures evidence; the review dispatcher spawns a separate Game Critics agent; development triage remains separate from the critic's report.

Two gameplay layers coexist: fixed/predefined bootstrapped mechanisms and runtime-generative content/plots/agent behavior within those mechanisms. Bootstrap defines the capability vocabulary and validators. Explicit core-rule extensions repeat bootstrap validation; community content and ordinary runtime jobs cannot silently redefine the game.

Example descriptor:

```json
{
  "gameId": "my-game",
  "rulesVersion": 1,
  "contentContract": "my-game/region-v1",
  "entrypoints": {
    "client": "game/client/main.tsx",
    "rules": "game/engine/definition.js",
    "server": "game/server/index.js"
  },
  "gameSkills": ["skills/my-game/SKILL.md"],
  "bootstrapChunks": [{"target": "first-expedition", "file": "content/chunks/first-expedition.json"}]
}
```

The descriptor points at owned files, and bootstrap rejects paths outside the project. Pre-generated templates are JSON data validated by the game. Actual compiled output comes from the project's build command; the manifest pins source/design and content contracts rather than pretending to generate arbitrary executable gameplay by itself.
