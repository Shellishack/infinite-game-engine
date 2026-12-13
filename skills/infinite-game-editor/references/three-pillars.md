# Three equally authoritative design pillars

Use this workflow for new game authoring and material gameplay, visual or narrative redesigns. Design before coding, then implement automatically by default. Game-owned specifications and selected references direct implementation; engine skills provide the process. Showing designs first is opt-in. Agent selection must never be recorded as human approval.

## 1. Design the experience together

Develop these three pillars before writing production game/UI code. None is optional decoration added after implementation.

| Pillar | Decisions to make | Game-owned record |
| --- | --- | --- |
| Gameplay/mechanics | Player fantasy, primary verb, core loop, meaningful decisions, feedback, mastery, costs/rewards, constraints, progression and recovery | `gameplay.md` |
| Aesthetics/art direction | Art style, palette, silhouettes, materials, animation, atmosphere, sound direction, camera/terrain readability and UI hierarchy | `ART.md`, `UI.md`, `design/` concepts |
| Storytelling | Premise, player motivation, characters, stakes, plot/branches, discoveries, consequences, payoff and continuing-world canon | `STORY.md`, story diagrams/storyboards |

For mechanics, explain what the player repeatedly does and why the next action matters. Specify representative costs, rates and reward units; trace how tools, levels, production or rising difficulty create new choices rather than bigger counters alone. Describe the first satisfying action, first milestone, mid-game challenge and failure/recovery route. Treat the proposed engagement hook as a playtest hypothesis. Validate engagement through observed play; numerical growth alone is not evidence that a game is compelling.

For aesthetics, plan the game world and UI as one experience. Show representative terrain, characters, interactive objects, framing and HUD together. Plan how the player distinguishes an actionable target, a successful action and a rejected action. Include a key menu and important disabled/loading/error states. Match the art direction to the mechanics and emotional tone; a generic dashboard with decorative assets is not an art plan.

For storytelling, answer why the player acts, who or what changes because of it, and what completion means. Connect milestones to visible narrative consequences. Systemic or lightly narrated games still need an intentional premise and progression context; they need not force cutscenes or extensive dialogue. Define canon and the vocabulary/constraints for future generated chunks. Narrative text cannot independently grant items, complete missions or change authoritative rewards.

## 2. Create concrete visual and story references

Use ImageGen for new game concepts, UI/UX designs, and HUDs, including material visual redesigns. Show a representative game scene and its interface together so the artwork guides the UI style in context. Where desktop and touch layouts differ, include the relevant device view in the visual study. Keep the prompts and selected images with the game project. Record in `UI.md` which choices carry forward into the playable interface, such as palette, typography, icon treatment, panel materials, and information hierarchy. Follow the applicable image-generation skill. If ImageGen is unavailable, disclose the limitation and use an isolated HTML mockup or explicit reference proposal. Creating concrete visuals remains part of the design phase even when no review was requested.

For a 3D concept, show the skybox in the gameplay view and prepare it as a separate background asset. Use a seamless 360° equirectangular panorama or six matched cubemap faces. Record the selected asset, projection, and scene assignments in `ART.md`. Match its horizon, lighting direction, and atmosphere to the terrain. Check wrap seams, orientation, and terrain readability from the intended gameplay camera before shipping it.

Follow [Game UI Art Direction](../../infinite-game-ui/SKILL.md) for production UI artwork. Use ImageGen for missing artwork and record the chosen asset paths and intended display sizes in the game's `UI.md`.

Use HTML/CSS mockups when layout, hierarchy, responsive behavior or interaction states need to be evaluated. Save them under `design/`, label them as design studies, use dummy data, and keep them separate from the production client. Prototype clicks may demonstrate proposed UI states; they must not bootstrap executable gameplay, wire authoritative actions or be presented as a playable game. After selecting the direction, implement the real game in production code. Do not begin production work while an explicitly requested design approval/selection checkpoint is pending.

Use Mermaid diagrams, beat graphs, branching maps, storyboards or generated images to explain story structure. Pair each major beat with the gameplay milestone that triggers it and the consequence the player actually sees. Illustrations communicate direction; they do not replace a written plot/canon contract. For example, a fictional recovery arc might connect restoring a pump to meeting a stranded resident, reopening a village route and making the harvest festival possible. State which consequences are authored and which may vary in later generation.

Prepare a concrete design: gameplay loop/progression, visual artifact(s), narrative flow, tradeoffs and intended implementation scope. By default, select the strongest coherent direction within the request and proceed directly into implementation. If the developer wants to see designs first, present actual artifact previews/links before implementing and follow their requested checkpoint. Use the selected ImageGen concept as the visual reference. Add an HTML mockup when responsive layout, input, or interaction needs validation.

Example story-to-mechanics diagram (fictional design study):

```mermaid
flowchart LR
  A[Outpost loses clean water] --> B[Explore and obtain pump parts]
  B --> C[Repair pump through legal crafting]
  C --> D[Resident returns and village route opens]
  D --> E[Grow supplies for the harvest festival]
  E --> F[Community recovery payoff and new trails]
```

Use this level of concrete causal linkage, adapted to the actual game's story, rather than a generic beginning/middle/end chart. The selected story diagram guides implementation; its arrows are not executable rewards.

## 3. Select a direction; review only when requested

For an ordinary request to build, extend or redesign a game, finish the three-pillar design phase, select references and chain directly into implementation. Do not end the turn with “approve this design?” or “should I implement?” Do not impose a design approval gate merely because a new visual artifact was created.

When the developer asks to view or review designs first, present concrete artifacts before implementation. Follow the requested sequence: design-only work ends with the designs; an explicit approval, selection or waiting checkpoint stays pending until the developer responds; a request to show the design and then build without a checkpoint allows showing it and continuing. Ask only for missing information that materially blocks the requested work, not routine design permission.

Record in game-owned `DESIGN.md`:

- Selected concept/mockup files, revision or content hash and direction.
- Whether the direction was selected by the agent or developer, and the requested review mode.
- Linked `gameplay.md`, `ART.md`, `UI.md` and `STORY.md`, scope, constraints and unresolved questions.
- Actual developer approval evidence only if it was given. Preserve existing `DESIGN-APPROVAL.md` records; do not manufacture or overwrite human approval history.

Existing developer-approved references and corrections remain authoritative within their scope. New details may be designed and implemented autonomously when the request permits them; changes outside the authorized scope still require clarification. Material changes do not create a new automatic design gate unless the developer requested one.

If authorized delegation is used, pass the selected references, scope and review mode to implementation agents. An explicit developer-requested checkpoint applies to all agents; neither elapsed time nor another agent's verdict supplies the developer's response. This workflow does not itself request delegation.

## 4. Implement and compare

After design selection and any explicitly requested review checkpoint, use Babylon-backed engine adapters and implement the game-owned mechanics, scenes, UI and narrative against the selected references. Preserve accessible HTML controls; concept images are references, not flattened functional interfaces. Translate art into validated assets and pin accepted resources. Keep community/live generation within the selected style and story/mechanics contracts.

At playable milestones, test all three pillars: decisions and numerical pacing through actual play, aesthetic fidelity/readability through inspected screenshots, and motivation/consequences through observed narrative progression. Compare the implemented world/UI with the selected images/mockups. Preserve criticism and disagreements, and improve within the authorized scope. Show revised concepts first when the developer requested review; do not add a default approval round to ordinary iteration.

Completion is a coherent playable experience, not just a passing build, concept image, plot diagram or increasing counter. Record what was observed, what remains untested and the next design/implementation experiment.
