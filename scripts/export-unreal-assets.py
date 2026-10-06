"""Run inside Unreal with Python Editor Script and glTF Exporter plugins enabled."""
import json
import os
from pathlib import Path
import unreal

output = Path(os.environ['INFINITE_ASSET_OUTPUT'])
for index, object_path in enumerate(json.loads(os.environ['INFINITE_UNREAL_ASSETS'])):
    asset = unreal.load_asset(object_path)
    if asset is None:
        raise RuntimeError('Cannot load asset: ' + object_path)
    target = output / f'{index:04d}.glb'
    messages = unreal.GLTFExporter.export_to_gltf(asset, str(target), unreal.GLTFExportOptions(), set())
    if messages is None or not target.exists():
        raise RuntimeError('glTF export failed: ' + object_path)
