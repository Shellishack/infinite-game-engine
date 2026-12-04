# Skill-authored game projects

The Infinite Games authoring interface is a set of engine skills and developer tools. A skill takes the designer's prompt, writes the game's design contract and implementation, prepares starter chunks/art, and builds a playable runtime that embeds shared engine libraries.

In the Infinite Games workspace, put each game in `games/<project>/` with its own Git repository. The shared engine and its skills live at `engine/` in a separate repository. Local game dependencies on that checkout use `file:../../engine`.

Preferred new-project layout, comparable to Infinite Pokémon:

```text
gameplay.md                 Core gameplay and generation boundaries
engine.project.json         Entry points, content contract, bootstrap chunks and supported devices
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
  "supportedDevices": ["windows", "android"],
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

Declare the game's supported devices in `supportedDevices`. The [client test matrix](PLAYTESTING.md#supported-devices) maps these targets to the required browser and package checks.

The descriptor points at owned files, and bootstrap rejects paths outside the project. Pre-generated templates are JSON data validated by the game. Actual compiled output comes from the project's build command; the manifest pins source/design and content contracts rather than pretending to generate arbitrary executable gameplay by itself.

## Game home screen

Gameplay rules and simulation run through `@infinite-games/engine/core`. Babylon
scenes run through `@infinite-games/engine/client/scene`, with React bindings at
`@infinite-games/engine/client/renderer`. These modules can run independently of
the optional menu module at `@infinite-games/engine/client/ui`. Pass `home` to `GameStart`
to show the home screen before mounting gameplay. Omit `home` or skip the UI
import to launch directly into play. `GameHomeScreen` is also available for games
that manage their own entry flow. Its linked engine credit is built in. The
game supplies the title, art direction and optional actions such as Continue.
Keep the credit visible and keyboard-accessible in game-owned styles.

```tsx
import { GameStart } from '@infinite-games/engine/client/ui';
import { PlayableGame } from './playable-game';

export function GamePage({ showHome }: { showHome: boolean }) {
  const home = showHome ? {
    title: 'The Last Lantern',
    className: 'lantern-home',
    children: <p>Light the way home through the flooded marsh.</p>,
  } : undefined;

  return (
    <GameStart home={home}>
      <PlayableGame />
    </GameStart>
  );
}
```

The selected [home screen design study](../design/game-home-screen-v1.html)
is revision 1, selected by the agent for the shared layout. It demonstrates the
title and premise leading into Play, with credit in a small footer. Its sample
colors and typography belong to the study. Each game supplies its own treatment.

## Reserved generation guidelines
Every game may own generation-guideline/ with any Markdown files and nested folders. The runtime automatically reads all .md files (case-insensitive), in deterministic path order, and appends named sections to the game generation instructions. No gameSkills registration is needed. Existing gameSkills remain supported for compatibility. Both server jobs and standalone/native generation services send these instructions to the configured harness.

Example: generation-guideline/UI.md, generation-guideline/level/background.md, generation-guideline/level/terrain.md, generation-guideline/zombie.md. The entire folder is considered, not only the file matching a requested chunk. The developer owns its vocabulary, creative rules and entity contracts. Generated/community content cannot modify it. Guidelines are instructions, never executable game rules; validators remain authoritative.

Limits: 128 Markdown files, 64000 bytes per file, 256000 bytes combined, nesting depth 16. Other files are ignored. Symbolic links/junctions are rejected to prevent escaping the project. Exceeding limits is an explicit load error, never silent truncation. Missing or empty folders are supported. Restart/reload the generation host after editing; edits are not hot-watched and do not retroactively regenerate cached chunks. The bootstrap manifest records guideline paths/hashes as informational generation metadata, separate from executable source hashes, so text-only guideline edits do not require a gameplay rebuild. Build/deploy must include the folder on the generation host; browser assets need not expose it.
