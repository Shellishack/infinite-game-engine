---
name: infinite-game-engine
description: Run or extend Infinite Games projects, including game UI and HUD authoring with production ImageGen assets, bounded content generation, and authoritative gameplay.
---

# Infinite Game Engine

**Localization is required from day one.** Follow [Game localization](../infinite-game-localization/SKILL.md) for every game and feature. Always use stable labels from centralized locale catalogs for all player-facing text, including dialogue, menus, HUD, accessibility labels, world signs and errors. Never hardcode inline player text. Keep text out of generated art and store IDs in game state. Validate translation coverage, layout and demo isolation before release.

For game-design or substantial feature specifications, use [Game Design and Development Planning](../infinite-game-plan/SKILL.md), then integrate game-owned rules into `gameplay.md`. It connects concrete story beats, exact catalogs/mechanics, player interactions and acceptance rather than supplying only an implementation roadmap.

In editing/development mode, start with **three equally authoritative pillars: gameplay/mechanics, aesthetics/art direction and storytelling**. Route through [the design-first workflow](../infinite-game-editor/references/three-pillars.md) before production game/UI implementation. Prepare visual concepts with image generation and/or isolated HTML mockups, explain narrative flow with diagrams/storyboards, and align them with the gameplay loop. By default, select a coherent visual direction and chain directly into implementation without asking for design permission. Record the artifact revision, scope and agent/developer selection provenance in the game project. Show designs first when the developer requests a preview or review; honor explicit approval, selection, waiting or design-only checkpoints. Preview-and-build without a checkpoint permits showing and continuing. Preserve existing developer-approved references and constraints; never fabricate human approval.

The shared world engine is Babylon.js for 2D, 2.5D and 3D. Use `@infinite-games/engine/client/renderer` and the [rendering contract](../../docs/RENDERING.md); do not add another world renderer. Bootstrap records and validates the Babylon backend. Authoritative server rules, harness, multiplayer and persistence remain in the shared runtime. React/DOM menus and texture-authoring canvases work alongside Babylon scenes.

Load [Game UI Art Direction](../infinite-game-ui/SKILL.md) whenever creating or visually updating player-facing UI, including individual screens, panels and controls in existing games. Use ImageGen for missing production artwork such as themed icons, frames, panel textures and illustrations. Save and wire the assets into the game. Use code for layout, live text, accessibility and input states. An ImageGen concept can guide the design, but it does not satisfy the production art step.

Use [Add 3D Game Models](../infinite-game-3d-models/SKILL.md) to create code-authored or AI-generated models and integrate them into the Babylon.js client.

Use this skill when setting up a compatible game or adding its generation adapter. Read the game's own skill for its schema and rules.

The game's root `gameplay.md` is its designer-owned core gameplay contract. Engine authoring, runtime and community tools live in `engine/skills/`, separate from game-owned generation skills. Use `infinite-game-editor` to author/bootstrap a compiled game package, `infinite-game-runtime` for bounded live preparation, and `infinite-game-community` to reuse or share chunk packages. Community content is a third source alongside bootstrap content and live harness output.

1. A **seed** is the player's prompt, not a random number. Keep it with the saved run.
2. Game adapters own rules, legal actions, validation, and a procedural fallback. The engine owns job scheduling, the harness boundary, persistence, and HTTP serving.
3. Models propose JSON content. Validate it before publishing it. Never treat narrative output as a legal move or bypass the adapter's rules.
4. A compatible model can be enabled with `OPENROUTER_API_KEY` and `INFINITE_GENERATION_MODEL`. Keep credentials on the host. Procedural mode runs without credentials and is labeled accordingly.
5. `INFINITE_JEV_ENABLED=1` opts into Jev for bounded decisions where the adapter requests one. The engine checks legal options and falls back to rules when the model is unavailable, uncertain, or invalid.
6. Reuse visited content and authoritative history. Generate new units at scene, floor, or wave boundaries; never pause movement or combat waiting for a model decision.

Workspace games live under `games/` and install separately. Game projects that use the local shared engine declare `file:../../engine`.

Use [Playtest](../infinite-game-playtest/SKILL.md) to verify playable iterations through actual controls and screenshot review. [Independent Game Review](../infinite-game-review/SKILL.md) dispatches a separate [Game Critics](../game-critics/SKILL.md) specialist; its evidence-based verdict feeds the next development cycle without replacing mechanical acceptance.

Use [Game Release](../infinite-game-release/SKILL.md) to prepare and verify storefront submissions, publish the game's privacy site, and track review or rollout on Google Play, Apple App Store, Steam, or itch.io.

Optimize game marketing for new installs by default. Carry that goal through creative selection, store links, campaign bidding and reporting. Use a different objective only when the developer explicitly requests it. A request for a video format or placement does not change the goal.

For game promotion, use [Store Listing Covers](../infinite-game-promotion-store/SKILL.md) for store artwork and screenshot galleries, [Game Promotion Posts](../infinite-game-promotion-posts/SKILL.md) for organic copy and outreach, [Game Promotion Shorts](../infinite-game-promotion-shorts/SKILL.md) for gameplay video, and [Game Promotion Ads](../infinite-game-promotion-ads/SKILL.md) for paid acquisition campaigns.

## Shared game controls

Follow [Game Controls](../../docs/GAME-CONTROLS.md) for every authored or changed control system. Plan keyboard/mouse and touchscreen equivalents for every gameplay action in the game-owned `gameplay.md`; gamepad support is optional. Reuse `@infinite-games/engine/client/controls` presets and input helpers where appropriate, or implement custom adapters under the same semantic-action, simultaneous-pointer, focus/cancellation and server-authority contract. Include touch layouts in the selected visual references before production UI implementation; show them first and honor review checkpoints when requested. Verify both input modes and disclose emulation versus real-device evidence; shared helper tests do not verify a game integration.
