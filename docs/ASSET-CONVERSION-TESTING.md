# Real asset conversion checks — 2026-10-07

Tested with Blender 4.4.3, Windows Python, Babylon.js 8.56.2, Playwright Chromium and Khronos glTF Validator. Sources were public downloads rather than generated test triangles. Converted files, source licenses, validator reports, browser inspection JSON and screenshots remain in `.cache/real-asset-test/`; third-party assets are not shipped with the package.

## Inputs and results

The Unreal CLI's source-model route downloaded Assimp's [animated FBX sample](https://github.com/assimp/assimp/blob/master/test/models/FBX/animation_with_skeleton.fbx) directly over HTTPS and converted it using background Blender. This tests portable FBX conversion; it does not test native Unreal assets.

The Unity CLI downloaded the published [Evolving Modular Robots Unity package](https://github.com/FrankVeenstra/EvolvingModularRobots_Unity/blob/main/UnityPackage/EvolvingModularRobots.unitypackage), reconstructed its source files and converted all five FBXs. A subsequent local-package run verified the texture lookup fix.

| Converted model | Babylon mesh primitives | Vertices | Skeleton / animation | Result |
| --- | ---: | ---: | --- | --- |
| animation_with_skeleton | 1 | 2,439 | 17 bones, 1 animation, 51 targets | Loaded and rendered |
| Cube | 3 | 1,826 | None | Loaded and rendered with textures |
| Emerge | 13 | 2,320 | None | Loaded and rendered with textures |
| TrilobyteHead | 9 | 4,761 | None | Loaded and rendered |
| TrilobyteSegment | 8 | 2,393 | None | Loaded and rendered |
| TrilobyteTail | 2 | 200 | None | Loaded and rendered |

All six outputs passed Khronos validation with zero errors. Babylon WebGL loaded every referenced texture, reported no uncaught page errors, and produced screenshots. The preview starts imported animation groups; this does not establish exact motion fidelity against the source FBX. Screenshots of Emerge and TrilobyteHead were visually inspected.

## Findings and changes

- The first Unity conversion missed metallic, roughness and other maps whose FBX paths pointed outside the model's own folder. Those images were present elsewhere in the package. The exporter now searches the extracted input tree for unique matching image filenames and reloads them before export. Emerge grew from approximately 95 KB to 9 MB with embedded textures; browser checks confirmed all its texture objects were ready.
- Default MSYS Python failed HTTPS certificate verification. The bundled Windows Python succeeded without bypassing TLS verification. Set `INFINITE_ASSET_PYTHON` to a working Python installation when necessary.
- Validator warnings remain: two tangent-space warnings on Cube, nine on Emerge, and one skinned-mesh parent-transform warning on the animated sample. Blender also warns about texture sampler differences and truncates the animated sample to four joint influences per vertex. These are fidelity limits to review, even though files load and render.
- Four Python conversion tests and the CLI integration test passed after the texture change. The CLI integration test exercises both commands with all three target flags and Babylon loading.

## Reproduction

From the engine repository, choose new output directories and an installed Blender executable:

```powershell
$env:INFINITE_ASSET_PYTHON = 'C:/path/to/windows/python.exe'
node bin/convert-unreal-assets.mjs https://raw.githubusercontent.com/assimp/assimp/master/test/models/FBX/animation_with_skeleton.fbx --output .cache/fbx-check --blender D:/Blender/4.4/blender.exe
node bin/convert-unity-assets.mjs https://raw.githubusercontent.com/FrankVeenstra/EvolvingModularRobots_Unity/main/UnityPackage/EvolvingModularRobots.unitypackage --output .cache/unity-check --blender D:/Blender/4.4/blender.exe
node scripts/check-converted-assets.mjs .cache/fbx-check .cache/unity-check
```

Native Unreal `.uproject`/`.uasset` export, native Unity prefab reconstruction, and Three.js/PlayCanvas rendering remain unverified. The machine has old Unreal installation registry entries, but their editor executables are absent. Target flags currently record renderer intent while producing the same GLB format.
