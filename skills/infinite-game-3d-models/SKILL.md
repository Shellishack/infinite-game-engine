---
name: infinite-game-3d-models
description: Create, import, and integrate 3D game models for Infinite Games. Use for code-authored Three.js models ported to Babylon.js, and AI-generated models from Meshy, Tripo, or comparable providers.
---

# Add 3D game models

Read the target game's `AGENTS.md`, `gameplay.md`, art direction and existing asset pipeline. Determine what the model represents, how it appears at the actual play camera, and what the player can do with it. Establish dimensions, facing direction, pivot, required moving parts or animation clips, and the target device budget before creating the model. Follow the [three-pillar workflow](../infinite-game-editor/references/three-pillars.md) when new art direction is in scope.

## Choose an authoring route

### Code-authored geometry

Use code-authored geometry for precise dimensions, modular pieces, repeatable variants or controlled motion. For example, build a modular machine from primitives and custom geometry with named pivots for its doors and moving parts. Keep the editable source and any seed or parameters needed to reproduce the result.

Three.js may be used in an isolated authoring or export tool. For a reusable asset, export the mesh, materials, embedded textures and required clips as a self-contained GLB with [Three.js GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html), then load it with Babylon.js. When geometry must be constructed or modified live, port the necessary geometry and material logic to Babylon.js. Recreate any Three.js-specific controllers or shader effects that the export does not carry. Keep Three.js out of the game client's dependencies and preserve the [Babylon.js runtime contract](../../docs/RENDERING.md).

### AI-generated models

Use a dedicated 3D generator such as [Meshy](https://docs.meshy.ai/en/api/v2/text-to-3d) or [Tripo](https://docs.tripo3d.ai/) for organic forms, sculpted props and models that need detailed silhouettes. Use text-to-3D to explore shapes or image-to-3D with a game-owned or authorized reference to match an approved design. Describe the model's silhouette, proportions, material, palette and pose. Supply alternate views when the shape is ambiguous and the provider supports them.

Check output rights and authorized credits before submitting a job. Record the provider, model version, input or reference, prompt, task ID, and chosen output. Download the selected GLB and source assets to the owning game project. Preserve the rights and provenance record alongside them. Keep provider keys and temporary signed URLs out of shipped files. Inspect the actual mesh from multiple angles before accepting it. Clean up geometry, UVs, materials or rigging where the generated result needs it.

## Integrate and verify

1. Inspect scale, orientation, placement pivot, normals, textures, transparency and required animation clips. Check triangle count, texture sizes and material count against the game's supported devices. Use [asset conversion and inspection](../../docs/ASSET-CONVERSION.md) for conversion or Babylon-based GLB inspection when applicable.
2. Register the asset through the game's normal model registry or resource manifest. Use the existing hash-addressed resource pipeline for published chunks. Keep hitboxes, walkability, action targets and authoritative rules in the game-owned gameplay contract. Align model pivots and visual contact points to those rules.
3. Load the asset in the compiled Babylon.js client. Use the [browser-first playtest workflow](../infinite-game-playtest/SKILL.md) to inspect it at the actual camera distance and lighting, move around it where applicable, and exercise relevant targeting, placement and animation. For offline packages, confirm the model and textures load from bundled resources. Record which source route was used and what was verified in the game.
