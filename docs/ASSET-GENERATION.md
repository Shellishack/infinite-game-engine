# Imported game art and client architecture

The old dashboard renderer has been removed. Each game owns `app/App.tsx`, `app/game/controls.ts`, `app/game/Scene.tsx`, its gameplay adapter, and its assets. The engine exports transport/session hooks, movement interpolation, input timing, resource verification, renderer adapters, persistence and harness jobs. It does not supply a single gameplay screen to all clients.

## Image generation

The built-in image-generation tool produced eight PNG atlases, saved in each owning game's `public/assets/` directory. No Pokémon assets were copied.

| Project | Generated PNGs | Runtime interpretation |
| --- | --- | --- |
| Infinite Homestead | `actors.png`, `terrain.png`, `player.png`, `crops.png` | 4×4 objects/people, 2×2 surfaces, 3×4 directional walking frames, 4×3 mature crops |
| Infinite Automation | `actors.png`, `terrain.png` | 4×4 engineer/machine/resource sheet and 2×2 industrial surfaces |
| Infinite Zombie Survival | `actors.png`, `terrain.png` | 4×4 survivor/infected/props sheet and 2×2 town materials |

Generation prompt set:

- **Homestead actors:** transparent, exact 4×4 atlas; straw-hat farmer in teal overalls across four south-facing walk poses; four distinct residents; cottage, fruit tree, turnip, cow; chicken, seedling, market stall and crate. Warm overhead pixel art; no labels, borders or UI.
- **Homestead terrain:** exact 2×2 seamless overhead atlas of meadow grass, tilled soil, sandy path and turquoise pond water; warm pixel-art palette; no objects, directional shadows or text.
- **Homestead player:** use the generated farmer as the identity reference; exact 3×4 transparent sheet, three standing/walk frames each facing south, west, east and north; preserve clothing, proportions and foot baseline.
- **Homestead crops:** use the generated farming art as the style reference; exact 4×3 transparent atlas of turnip, carrot, peas, strawberry, tomato, corn, melon, pepper, pumpkin, potato, beet and cabbage. Mature plants on small soil patches; no labels or borders.
- **Automation actors:** exact 4×4 transparent industrial pixel-art sheet; four side-facing engineer walk poses; furnace, generator, assembler, drill; conveyor, storage crate, press, pump; iron, coal, copper and pine tree. Petrol blue, copper and warm furnace light; no text or UI.
- **Automation terrain:** exact 2×2 seamless industrial atlas of bedrock, compacted earth, weathered steel and dark cave rock; straight-on pixel art; no objects, perspective or labels.
- **Zombie actors:** exact 4×4 transparent gritty orthographic sheet; four survivor walk poses, four infected walk poses, abandoned clinic, wrecked car, barricade, crate, tree, streetlamp, fuel can and medicine bag. No graphic gore, text or interface.
- **Zombie terrain:** exact 2×2 seamless albedo atlas of cracked asphalt, weathered red brick, sidewalk concrete and overgrown grass; muted natural palette; no directional baked shadows or labels.

The two reference-based generations used only the original generated Homestead atlas. Imported pixels are unchanged; frame rectangles account for atlas dimensions that are not exact multiples of the grid.

## Models and audio

`scripts/build-characters.mjs` creates original articulated, beveled character meshes with embedded walking animation and exports GLB files. These are authored procedural models, not output from a 3D AI-generation service. A callable 3D generator was unavailable in this environment.

`scripts/build-audio.mjs` creates original PCM WAV footstep, mining, planting, watering, pickup and impact sounds. Homestead also has a small composed music loop. Audio begins after a user gesture.

## Import and publication

Run the following from the owning game directory after changing its source assets:

```sh
node ../../engine/scripts/import-art.mjs
node ../../engine/scripts/build-characters.mjs
node ../../engine/scripts/build-audio.mjs
npm run build
```

The import validates decoding, size, alpha and frame coordinates; emits immutable content-hash filenames; and records source/provenance in `manifest.json`. Runtime resource loading verifies hashes before use. Starter packs are versioned, and the correction migrates former placeholder packs without discarding gameplay state. Future regenerated packs retain preview/accept/rollback behavior.

Game asset jobs now carry semantic slot/layout contracts (`actors`, `terrain`, `player`, `crops`, `survivor`, `infected`) and reference hashes. Pixels do not define collision. Direct controls and physics belong to the owning game adapter.
