# Headless asset conversion

Two packaged CLIs and skills import Unity/Unreal art into portable self-contained glTF 2.0 binary (GLB). No billing or hosted conversion service is implemented. Python 3.10+ is required; set `INFINITE_ASSET_PYTHON` if `python` is not on PATH. No tools are downloaded automatically.

| Input | Route | Requirement |
| --- | --- | --- |
| GLB | Validate and copy | Python |
| FBX, OBJ, glTF, blend | Blender background import/export | Blender 4.x |
| ZIP of source models | Extract, convert each model | Blender unless all GLB |
| Unity `.unitypackage` | Reconstruct source asset paths, convert models | Blender unless all GLB |
| Unreal `.uproject` or project ZIP | Export selected object paths | Matching UnrealEditor-Cmd, Python and glTF exporter plugins |
| Unity serialized assets/prefabs/bundles | Separate extraction/editor workflow | Not automated by shipped CLI |
| Loose `.uasset`, cooked/encrypted packages | Supply matching project/source instead | Not supported directly |

```sh
convert-unity-assets ./art.unitypackage --output ./converted --target threejs
convert-unreal-assets https://example.com/art.zip --output ./converted --target playcanvas
convert-unreal-assets ./Art.uproject --output ./converted --unreal /path/to/UnrealEditor-Cmd --asset /Game/Art/Chair.Chair
```

From a checkout, prefix with `node bin/` and suffix the command name with `.mjs`. `--help` lists executable paths, limits and targets. Output must be a new directory. Work runs in a temporary directory; exporter errors or invalid GLBs prevent publication. Downloads and expanded archives default to a 2 GiB limit (`--max-bytes`), archive traversal/links are rejected, and individual exporter processes default to a 900-second timeout (`--timeout`). URLs must be direct HTTP(S) file downloads; store login, purchasing and HTML pages are not handled. URL query credentials are omitted from the manifest. Convert only authorized assets and retain licenses separately.

Output contains numbered GLBs and `manifest.json` with source engine, intended renderer, relative files, SHA-256 hashes, byte counts, animation counts and required extensions. GLB checks cover container framing, version, JSON and embedded dependencies; they do not replace the Khronos glTF Validator or a renderer check. `--target` records intent without changing the GLB. Load with Three.js GLTFLoader, Babylon.js glTF loader or PlayCanvas container assets. This adds asset preparation tools, not new renderer adapters.

Unity package extraction preserves source file names and texture neighbors, but not `.meta` GUID references or prefab composition. Each model exports separately. Blender FBX conversion may lose Unity material configuration; custom Unreal materials may need baking. Scripts, native shaders, gameplay, collisions and engine-specific controllers require separate authoring. Native engine/project/plugin execution and blend imports belong in an isolated environment when the source is untrusted.

Blender resolves missing FBX texture paths by searching the extracted input tree for a unique matching filename. Ambiguous or absent matches remain warnings for manual repair. If URL downloads fail with certificate verification under MSYS Python, select a Windows Python installation with a working trust store using `INFINITE_ASSET_PYTHON`; retain TLS verification.

See [real-asset test results](ASSET-CONVERSION-TESTING.md). To inspect conversion outputs locally, run `node scripts/inspect-converted-assets.mjs <output-directory>` for geometry/rig counts. For textured assets, run `node scripts/check-converted-assets.mjs <output-directory>` from this repository; it uses Vite and Playwright Chromium, loads the GLBs in Babylon.js WebGL, and writes PNGs plus `browser-inspection.json`. Browser inspection currently requires output directories inside the repository and a free localhost port 5187. The scripts do not publish assets to a game.

Inspect the result in the chosen renderer for scale, axes, textures, alpha, animation and skeleton behavior. Validate extension support. Integrate using the game's resource/content contract: these manifests are conversion records, not chunk packages. The shared client uses hash-addressed `/assets/<sha256>.glb` or `/resources/<sha256>.glb` with matching byte counts; stage through the existing resource publication process and game validation rather than copying a manifest into a live save.

Primary references: [Blender glTF export API](https://docs.blender.org/api/current/bpy.ops.export_scene.html), [Unity batch mode](https://docs.unity.com/en-us/engine/6000.3/manual/unity-editor/command-line-arguments/editor), [Unreal glTF export](https://dev.epicgames.com/documentation/en-us/unreal-engine/exporting-unreal-engine-content-to-gltf), [PlayCanvas formats](https://developer.playcanvas.com/user-manual/assets/models/exporting/).
