---
name: convert-unity-assets
description: Convert downloaded Unity asset packages, source models or direct asset download URLs into GLB resources for Infinite Games, Three.js, Babylon.js or PlayCanvas.
---

# Convert Unity assets

Run from the installed engine package or this repository. Use Python 3.10+; Blender 4.x is required for FBX, OBJ, glTF and blend inputs. Existing self-contained GLB needs neither Unity nor Blender.

```sh
node bin/convert-unity-assets.mjs ./art.unitypackage --output ./converted --target babylonjs --blender /path/to/blender
node bin/convert-unity-assets.mjs https://example.com/art.zip --output ./converted --target threejs
```

The npm-installed command is `convert-unity-assets`. `--target` accepts `threejs`, `babylonjs`, and `playcanvas`; all produce the same portable GLB, with the intended renderer recorded in the manifest. See [conversion contract](../../docs/ASSET-CONVERSION.md) for limits, manifest and publication checks.

Prefer source models: the CLI reconstructs Unity package `pathname` entries and keeps nearby textures, then converts each model independently. It does not reconstruct prefab transforms, Unity material assignments, Animator Controllers, terrain, serialized meshes or scripts. Missing textures and materials must be repaired before accepting the output.

If a package contains only serialized Unity objects or the user needs prefab fidelity, use a compatible licensed Unity editor in batch mode with an installed glTF exporter. The shipped CLI does not automate that route. Read the current [Unity command-line reference](https://docs.unity.com/en-us/engine/6000.3/manual/unity-editor/command-line-arguments/editor) and [UnityGLTF exporter](https://github.com/KhronosGroup/UnityGLTF) before creating project-specific automation. For bundles, assess [AssetRipper](https://github.com/AssetRipper/AssetRipper) version/input support; extraction alone is not a GLB conversion. Do not claim universal package conversion or silently install engines.

Use direct authorized download URLs, not store product pages. Do not execute downloaded scripts or open unknown blend/project files outside an isolated conversion environment. Review the resulting asset in the chosen renderer: orientation, units, textures, transparent surfaces, skinning, animation clips and extension support. Keep the asset's license with the game's asset records; acquisition does not imply redistribution rights.
