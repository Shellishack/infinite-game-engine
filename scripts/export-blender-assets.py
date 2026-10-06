import sys
from pathlib import Path
import bpy

arguments = sys.argv[sys.argv.index('--') + 1:]
source, output = arguments[:2]
texture_root = Path(arguments[2]) if len(arguments) > 2 else Path(source).parent
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
extension = source.rsplit('.', 1)[-1].lower()
if extension == 'fbx':
    bpy.ops.import_scene.fbx(filepath=source)
elif extension == 'obj':
    bpy.ops.wm.obj_import(filepath=source)
elif extension == 'gltf':
    bpy.ops.import_scene.gltf(filepath=source)
elif extension == 'blend':
    bpy.ops.wm.open_mainfile(filepath=source)
else:
    raise ValueError('Unsupported source model')
# FBX texture paths often refer to the author's workstation or another package
# folder. Resolve only unique filenames; ambiguous matches need manual repair.
texture_paths = {}
for path in texture_root.rglob('*'):
    if path.is_file() and path.suffix.lower() in {'.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp', '.tga', '.exr'}:
        texture_paths.setdefault(path.name.casefold(), []).append(path)
for image in bpy.data.images:
    if image.source != 'FILE' or image.packed_file:
        continue
    if Path(bpy.path.abspath(image.filepath)).is_file() and image.has_data:
        continue
    filename = image.filepath.replace('\\', '/').rsplit('/', 1)[-1].casefold()
    matches = texture_paths.get(filename, [])
    if len(matches) == 1:
        image.filepath = str(matches[0])
        image.reload()
        print('Resolved texture: ' + str(matches[0]))
    else:
        print('WARNING: Unresolved or ambiguous texture: ' + image.filepath)
bpy.ops.export_scene.gltf(filepath=output, export_format='GLB', export_animations=True)
