# Region planning and adjacent chunk demand

Import `proximityDemand` from `@infinite-games/engine/proximity-generation`.
The helper consumes the game's road graph, current location, already prepared chunk IDs, region road exits and next region target. It returns only unprepared outgoing neighbours and, when the player reaches a road exit, the next regional plan target. It performs no model calls or media generation.

Use two game-owned schemas: a lightweight region plan with locations/roads/story metadata, and separate playable location chunks with verified media. Publish the regional plan first. Generate location layouts, backgrounds, previews and entities only one road connection away; distant locations remain map markers. Prepare only the next region at a terminal road location. Reuse already prepared content from bootstrap/community/cache sources.

The game owns its region/town validation, themes, enemy families, navigation, asset quality and `generation-guideline/` instructions. The engine owns ordinary jobs, provider calls, persistence and resource loading. An adapter's `generationContext` should reject non-adjacent requests before provider execution, and its publication validator should enforce the planned identity and regional boundaries. Prevent atlas inspection from eagerly fetching distant scenes. Keep successful generated plans/chunks in saves; avoid replacing visited towns.

This helper does not make a harness available, spend credits, change a renderer or remove job/storage budgets. A game must connect a real compatible provider, opt into generation and preserve its budget/error behaviour. Test plan→adjacent chunk→travel→next region, reject remote/eager generation, and verify native/server context reconstruction. Clearly label fixture providers versus real model generation.

Deadledger is the first integration. Its existing illustrated atlas stays intact, town scenes/previews are independently loaded, and its region/town contracts are documented in that game's `generation-guideline/level/regions.md`. Graph adjacency is a game rule; a free-roaming game can define block proximity differently.
