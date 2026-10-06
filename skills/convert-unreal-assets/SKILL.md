---
name: convert-unreal-assets
description: Convert Unreal source asset downloads or compatible Unreal project assets into GLBs for Infinite Games, Three.js, Babylon.js or PlayCanvas using headless tools.
---

# Convert Unreal assets

Run from this engine repository or installed package. Python 3.10+ is required. FBX, OBJ, glTF and blend source models use Blender 4.x in background mode; self-contained GLBs can be imported without an engine.

```sh
node bin/convert-unreal-assets.mjs https://example.com/source-art.zip --output ./converted --target playcanvas --blender /path/to/blender
node bin/convert-unreal-assets.mjs ./Art.uproject --output ./converted --target babylonjs --unreal /path/to/UnrealEditor-Cmd --asset /Game/Art/Chair.Chair
```

The npm-installed command is `convert-unreal-assets`. Repeat `--asset` for multiple Unreal object paths. Native conversion requires a matching engine version, all project dependencies, and enabled Python Editor Script Plugin and glTF Exporter plugin. A project ZIP is supported when it contains exactly one `.uproject`. Never run untrusted project plugins directly on the host; use an isolated environment. Exporting materials may require graphics support even with no visible editor UI; do not force `-NullRHI`.

The native route loads existing assets and invokes Unreal's glTF exporter. It does not import arbitrary standalone `.uasset` files into a new project, fetch Fab purchases, unpack encrypted `.pak`/IoStore content, translate Blueprints or reproduce custom shaders. Request a compatible source project or source model when dependencies are missing. For meshes/animation/world exports, check the matching engine's [glTF export documentation](https://dev.epicgames.com/documentation/en-us/unreal-engine/exporting-unreal-engine-content-to-gltf) and [Python API](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/GLTFExporter) for supported types and baking limitations.

`--target threejs|babylonjs|playcanvas` records the renderer; it does not translate gameplay code. See [conversion contract](../../docs/ASSET-CONVERSION.md). Review scale, axes, material baking, textures, LOD choice, skinning and animation in that renderer before publication. Retain license information alongside game assets. Use direct authorized download URLs rather than marketplace HTML pages.
