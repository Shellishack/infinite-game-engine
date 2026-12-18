---
name: infinite-game-ui
description: Create or visually update player-facing Infinite Games UI, from HUDs and menus to individual panels and buttons. Generate production artwork with ImageGen and integrate it into the game client.
---

# Game UI art direction

**Localization is required from day one.** Follow [Game localization](../infinite-game-localization/SKILL.md) for every game and feature. Always use stable labels from centralized locale catalogs for all player-facing text, including dialogue, menus, HUD, accessibility labels, world signs and errors. Never hardcode inline player text. Keep text out of generated art and store IDs in game state. Validate translation coverage, layout and demo isolation before release.

Begin with the [three-pillar design workflow](../infinite-game-editor/references/three-pillars.md). Aesthetic planning and concrete image concepts or isolated HTML mockups come before production UI or game implementation. By default, select a coherent artifact/revision and chain directly into the working interface in the game-owned client without asking for design permission. When the developer requests a preview or review, show the concepts first and honor any explicit approval, selection, waiting or design-only checkpoint. A preview followed by implementation without a checkpoint permits showing the design and continuing. This authoring skill does not automatically generate themes at runtime.

## Establish the visual contract

Read the game's instructions, `gameplay.md`, art specification, selected references and prior developer approvals and existing client. Preserve its session/input bridge and authoritative actions. Identify the setting, player role and two or three functional world motifs. Derive typography, materials, iconography and screen layouts from those references; don't reuse one game's Western skin for other settings.

If a relevant reference is missing, prepare a concrete concept first, then select a direction and implement by default. Include the world and HUD together, plus important menu, selection, loading and error states; present these first when the developer requests it. Put HTML design studies under the game's `design/` folder, with dummy data and no production simulation/backend wiring. Record artifact revision, scope, review mode and agent/developer selection provenance in `DESIGN.md`. Preserve actual prior approvals in `DESIGN-APPROVAL.md`; never label agent selection as human approval. Do not treat the design study as a shipped interface. Routine fixes within the selected direction require no new review unless requested.

Write a game-owned `UI.md` with palette tokens, typography roles/fallbacks, spacing, screen hierarchy, component states and prohibited treatments. Inventory title, loading/error, active HUD, pause/settings, shop, selection, results and progression. Distinguish fast combat reading from slower menu decisions. See [theme worksheet](references/theme-worksheet.md).

## Build the identity

1. Check the game's approved UI assets for reusable artwork. For missing artwork, use ImageGen to generate separate production images for the themed surfaces, frames, icons, stickers or other illustrations the design needs. This applies to new components in existing screens as well as full redesigns. Request transparent layers or blank label areas where the artwork sits behind interactive controls.
2. Save the selected assets in the game project's packaged asset directory, record their prompts and paths, and reference them from the playable UI. A concept image alone is insufficient. Use CSS and native controls for responsive layout, live text and numbers, hit targets, focus and state feedback. Avoid CSS gradients, pseudo-elements or hand-drawn SVG as substitutes for missing theme artwork. Routine layout or behavior fixes can reuse the existing visuals.
3. If ImageGen is unavailable or produces no usable result, reuse approved artwork where possible. State which assets are pending and continue with functional controls within the authorized scope. Follow any explicit developer instruction to use a different art source or treatment.

Give every actionable button an activation sound and use distinct gameplay cues where audio helps players understand the outcome. Start with theme-appropriate chill lo-fi for background music when it fits. Follow the [game audio guidance](references/sound-effects.md) for cue design, licensed or model-generated sources, mixing and listening checks.

- Own tokens, components and assets in the game client. Shared services must not impose a universal decorative skin.
- Match structure to the task: stock/capacity/price columns for a supply ledger, physical cards for upgrades, sparse resource displays for combat. Plain action labels and numerical effects take priority over flavor text.
- Use generated or approved game-owned art for in-game buttons, with a live label underneath and art for applicable interaction states. Follow [illustrated game buttons](references/illustrated-buttons.md). Keep controls and labels accessible in HTML or the project's native controls.
- For HUD and menu icons, prefer game-owned PNG or WebP assets over inline or programmatically drawn SVG. Reuse matching art from the game's assets, or generate missing icons to fit the selected style.
- Design primary, secondary, disabled, selected, loading, empty, warning and unaffordable states. Show quantities, prices and resulting effects explicitly.
- Keep implementation diagnostics subordinate. Give gameplay information the strongest hierarchy.
- Preserve keyboard focus, readable contrast, adequate targets, reduced motion, compact-window reflow and scrollable dialogs. Respect the game's pause/input-capture rules. Decorative HUD layers must not intercept gameplay input.
- Keep decoration outside the aiming area. Pair color with text or shape for low supplies and other warnings.

## Generation boundary

Bootstrap authoring may generate trusted client code which passes normal build/review. Runtime jobs may choose only validated, versioned theme IDs, bounded tokens and approved assets declared by the game. Never inject arbitrary generated CSS, HTML or JavaScript from a world prompt or community chunk. This skill does not implement live theme switching.

## Verification

Build the actual client. Use the [browser testing workflow](../../docs/PLAYTESTING.md#browser-testing-tools) for changed UI during development. Default to Playwright end-to-end testing and use Codex Browser, other browser-use tools, or direct Chromium controls for interactive inspection. Do not use desktop Computer Use. Inspect screenshots at desktop and compact sizes, exercise changed controls and keyboard focus, and check disabled, empty, error and low-resource states. Label fixture-only checks separately from normal gameplay. Follow the game's playtest/review requirements at playable milestones.

Fix clipping, unreadable HUD information and input/focus regressions before delivery. Verify that the packaged images load and appear in the running UI at their intended sizes. Retain evidence, tokens and the visual contract, linking this skill from game instructions. Report coverage limits and distinguish interface work from unfinished art/mechanics.

## Shared game controls

For phone HUD redesigns or desktop-to-Android ports, read [mobile layout lessons](references/mobile-layout.md). A desktop viewport scaled to fit a phone is a packaging fallback, not evidence of a usable touch interface.

Follow [Game Controls](../../docs/GAME-CONTROLS.md) for every authored or changed control system. Plan keyboard/mouse and touchscreen equivalents for every gameplay action in the game-owned `gameplay.md`; gamepad support is optional. Reuse `@infinite-games/engine/client/controls` presets and input helpers where appropriate, or implement custom adapters under the same semantic-action, simultaneous-pointer, focus/cancellation and server-authority contract. Include touch layouts in the selected visual references before production UI implementation; show them first and honor review checkpoints when requested. Verify both input modes and disclose emulation versus real-device evidence; shared helper tests do not verify a game integration.
