---
name: infinite-game-engine
description: Guide a Codex-compatible harness to run or extend games using the Infinite Games shared engine contract, prompt seeds, bounded skills, and authoritative runtime.
---

# Infinite Game Engine

For game-design or substantial feature specifications, use [Game Design and Development Planning](../infinite-game-plan/SKILL.md), then integrate game-owned rules into `gameplay.md`. It connects concrete story beats, exact catalogs/mechanics, player interactions and acceptance rather than supplying only an implementation roadmap.

Use this skill when setting up a compatible game or adding its generation adapter. Read the game's own skill for its schema and rules.

The game's root `gameplay.md` is its designer-owned core gameplay contract. Engine authoring, runtime and community tools live in `engine/skills/`, separate from game-owned generation skills. Use `infinite-game-editor` to author/bootstrap a compiled game package, `infinite-game-runtime` for bounded live preparation, and `infinite-game-community` to reuse or share chunk packages. Community content is a third source alongside bootstrap content and live harness output.

1. A **seed** is the player's prompt, not a random number. Keep it with the saved run.
2. Game adapters own rules, legal actions, validation, and a procedural fallback. The engine owns job scheduling, the harness boundary, persistence, and HTTP serving.
3. Models propose JSON content. Validate it before publishing it. Never treat narrative output as a legal move or bypass the adapter's rules.
4. A compatible model can be enabled with `OPENROUTER_API_KEY` and `INFINITE_GENERATION_MODEL`. Keep credentials on the host. Procedural mode runs without credentials and is labeled accordingly.
5. `INFINITE_JEV_ENABLED=1` opts into Jev for bounded decisions where the adapter requests one. The engine checks legal options and falls back to rules when the model is unavailable, uncertain, or invalid.
6. Reuse visited content and authoritative history. Generate new units at scene, floor, or wave boundaries; never pause movement or combat waiting for a model decision.

This project is a local package at `../engine`. For development, install each game project separately with its declared `file:../engine` dependency.

Use [Playtest](../infinite-game-playtest/SKILL.md) to verify playable iterations through actual controls and screenshot review. [Independent Game Review](../infinite-game-review/SKILL.md) dispatches a separate [Game Critics](../game-critics/SKILL.md) specialist; its evidence-based verdict feeds the next development cycle without replacing mechanical acceptance.

## Shared game controls

Follow [Game Controls](../../docs/GAME-CONTROLS.md) for every authored or changed control system. Plan keyboard/mouse and touchscreen equivalents for every gameplay action in the game-owned `gameplay.md`; gamepad support is optional. Reuse `@infinite-games/engine/client/controls` presets and input helpers where appropriate, or implement custom adapters under the same semantic-action, simultaneous-pointer, focus/cancellation and server-authority contract. Include touch layouts in approved visual references before production UI implementation. Verify both input modes and disclose emulation versus real-device evidence; shared helper tests do not verify a game integration.
