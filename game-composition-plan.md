# Composing gameplay and game styles

Status: initial engine implementation. `src/composition.js` registers versioned gameplay/style/integration contracts, checks compatibility, and produces an adapter used by the existing saved-world runtime. Engine tests exercise a small automation/survival contract with two mock spatial profiles. Existing game projects still use their own adapters; their live rules, geometry, and clients have not been migrated to this composition API.

## Goal

A game is an experience assembled from **one or more gameplay modules** and **one game style profile**. The two catalogs are independent: the same gameplay can appear in different styles, and a style can host different combinations of gameplay. A player's seed prompt and world brief customize that assembled game without changing its executable rules.

| Catalog | Owns | Examples |
| --- | --- | --- |
| Gameplay modules | Objectives, actions, state, progression, generation contracts, and validators for a playable loop | `automation`, `survival`, `tower-defense`, `exploration`, `interactive-novel` |
| Game style profiles | World topology, camera/view, movement, interaction affordances, input mapping, rendering, and asset constraints | `2d-sideview-tiles`, `2d-topdown-tiles`, `2.5d-isometric`, `3d-first-person`, `3d-third-person` |

“2D” or “3D” alone is too broad to determine whether a combination works. A side-view tile world and a top-down tile world have different pathfinding, construction, and combat constraints. Each style profile therefore specifies those concrete spatial and interaction capabilities. Visual themes such as pixel art, watercolor, or industrial sci-fi are separate presentation settings within a compatible style; they do not create new gameplay rules.

The existing Automation client's 2D, 2.5D and 3D **views** all share its side-view terrain, collision and construction rules. They are presentation modes of the current game, not three independent style profiles in this catalog.

## Game definition

The game definition is a versioned manifest, separate from a saved world. It selects a primary gameplay module, optional additional modules, one style profile, and explicit integration rules. A world is a persistent instance created from that definition and an approved seed/world brief.

```json
{
  "id": "automation-frontier-2d",
  "version": "0.1.0",
  "gameplay": [
    { "id": "automation", "version": "1", "role": "primary" },
    { "id": "survival", "version": "1", "role": "supporting" },
    { "id": "exploration", "version": "1", "role": "supporting" }
  ],
  "style": { "id": "2d-sideview-tiles", "version": "1" },
  "integrations": ["survival-consumes-factory-output", "exploration-unlocks-resources"]
}
```

`infinite-automation` can be the product's first flagship gameplay project. The initial vessel uses a Terraria-like side-view tile style. A later automation game could select a first-person or isometric style without redefining the automation loop, provided that style implements the spatial and interaction capabilities automation requires. The example manifest shows the supported engine shape; a project must still supply implemented modules, a style profile, integrations, and a compatible client.

## Contracts between the catalogs

Trusted project code registers contracts through `@infinite-games/engine/composition`:

```js
import { createCompositionCatalog, listCompositionCatalog, checkGameComposition, composeGameDefinition } from '@infinite-games/engine/composition';

const catalog = createCompositionCatalog({
  gameplay: [automationModule, survivalModule],
  styles: [sideViewStyle, firstPersonStyle],
  integrations: [factoryFeedsSurvival],
});
const definition = composeGameDefinition(gameManifest, catalog);
const choices = listCompositionCatalog(catalog); // independent gameplay and style lists
const compatibility = checkGameComposition(gameManifest, catalog);
```

`listCompositionCatalog` returns serializable picker metadata; `checkGameComposition` returns `supported`, `experimental`, or `unsupported` with a reason. A supported result means the registered contracts fit, not that the game has passed playtesting.

The manifest is data containing IDs, versions, roles and integration references. Registered module and style implementations are authored code. Generated content may fill validated content schemas but cannot register executable gameplay or style capabilities.

Each gameplay module declares:

- A namespace for its state, actions, events, and generated artifacts.
- Capabilities it **requires** from a style or shared simulation, such as tile placement, continuous coordinates, pathfinding, adjacency, inventory UI, or precise aiming.
- Capabilities it **provides**, such as item production, health and needs, enemy waves, research unlocks, or discovery events.
- Its authoritative reducers and invariants: for example, automation conserves resources and power; survival consumes supplies; tower defense resolves enemy routes and damage.
- Content schemas, generation skills, validators, and preparation boundaries.

Each style profile declares its coordinate model, world geometry, collision/navigation model, camera, controls, construction and targeting affordances, rendering and asset formats, and the capabilities it provides. A style may contain a style-specific implementation of a shared port, such as `placeStructure`, `findRoute`, or `selectTarget`, while gameplay rules call the port rather than assuming screen coordinates or a particular renderer.

The shared engine owns module registration, composition, generation jobs, validation, serialization, saves, and event dispatch. Gameplay modules own their legal rules. The selected style owns how those rules become spatial interactions and visible feedback. The engine should never infer a working 3D factory from the existence of a 2D renderer, and a style should not decide resource costs or unlocks.

## Composition rules

1. **Resolve capabilities before world creation.** Every required capability must have exactly one compatible provider. A missing provider rejects that combination with a useful explanation.
2. **Choose ownership explicitly.** One module owns each shared resource or rule. For example, automation owns power and machine production; survival owns needs and health. Other modules use declared events or services instead of editing each other's state directly.
3. **Require an integration contract for interactions.** Adding survival to automation needs rules that connect factory output to food, water, shelter, or hazard protection. Merely enabling both modules would produce two unrelated loops.
4. **Order actions deterministically.** Player actions, machine ticks, needs consumption, hazards, and combat resolve in a documented order. Transactions either commit together or fail without partial state changes.
5. **Validate the whole composition.** Module-local checks are necessary but insufficient: combined validation must prove that required resources, travel routes, production rates, and progression gates remain achievable in the selected style.
6. **Freeze published facts.** Save the definition and module/style versions with the world. Generated regions, recipes, unlocks, and player construction remain stable. An incompatible module or style change requires a migration or a new world, not silent reinterpretation.

The catalog is a set of **supported combinations**, not a promise that every entry can be multiplied by every other entry. Compatibility can be `supported`, `experimental`, or `unsupported`, with a reason and required integration contracts. The UI can offer valid combinations first and explain unavailable ones.

## Generation flow

1. Select gameplay modules and a style, then review the player's seed and world brief against that composition.
2. Generate a shared world plan with stable identities and constraints: terrain or rooms, resources, hazards, progression gates, and required module interactions.
3. Let each gameplay module propose its own bounded content against the committed world plan. The style translates spatial proposals into its geometry and assets.
4. Run schema, module, style, and cross-module validators. Publish only a complete playable unit with a procedural fallback where appropriate.
5. Prepare the next unit ahead of play; save the approved artifacts and their versions so returning players see the same world.

For Infinite Automation, the repeatable unit can be a technology and expedition stage. The generator may propose a new resource, production chain, hazard, and destination using supported operations. Validators check recipe dependencies, resource conservation, available deposits, machine throughput, power budgets, and reachable routes. It cannot invent a new physical machine behavior unless that behavior exists as an implemented capability.

## Example combinations

| Gameplay modules | Style | Experience | Extra contract needed |
| --- | --- | --- | --- |
| Automation + survival + exploration | 2D side-view tiles | Dig, build, automate supplies, and unlock new regions | Factory output satisfies survival needs; discoveries unlock resources |
| Automation + tower defense | 2D top-down tiles | Supply defenses through production lines during waves | Waves consume or threaten factory resources; routes avoid invalid placement |
| Automation + survival | 3D first person | Explore for inputs and construct a factory that sustains a base | 3D placement, navigation, transport, and survival feedback |
| Tower defense | 2.5D isometric | Place defenses around visible routes | Isometric targeting, placement, and route visualization |

These are target combinations, not claims of current support. The existing tower-defense prototype remains a single-adapter game until it is deliberately migrated to the module contract.

## Implementation path

1. **Define manifests and a compatibility checker:** implemented in the shared engine for newly registered contracts. Existing game adapters continue to run unchanged; a legacy tower-defense catalog entry has not been added.
2. **Extract shared action, event, and state namespaces:** implemented for composed definitions with namespaced actions, isolated module state, integration events and pinned saves. Existing adapter projects have not been split into these modules.
3. **Build the first composed vertical slice:** automation + survival in `2d-sideview-tiles`. Include one resource chain, one survival need, construction, power, a research unlock, and a persistent save.
4. **Add exploration and generated stages** only after the fixed slice is playable and its dependency, throughput, and reachability validators work.
5. **Prove recombination:** run one gameplay module in a second style, then combine a second gameplay module with the first style. This reveals whether the boundaries are real before expanding the catalog.

The first implementation should optimize for one strong composed game, while keeping the contracts clear enough to test a second combination. A general plugin marketplace or arbitrary player-authored module loading is outside this initial plan.
