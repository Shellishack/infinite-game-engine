"""Headless source-asset conversion. Python 3.10+, optional Blender/Unreal."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tarfile
import tempfile
import urllib.parse
import urllib.request
import zipfile

MODELS = {'.glb', '.gltf', '.fbx', '.obj', '.blend'}


def safe_path(root, name):
    name = name.replace('\\', '/')
    if ':' in name or name.startswith('/'):
        raise ValueError('Unsafe archive path')
    path = (root / name).resolve()
    if not path.is_relative_to(root.resolve()):
        raise ValueError('Archive path escapes extraction directory')
    return path


def unpack(source, root, limit):
    total = 0
    if source.suffix.lower() == '.unitypackage':
        with tarfile.open(source, 'r:gz') as archive:
            members = archive.getmembers()
            if len(members) > 100000:
                raise ValueError('Too many archive entries')
            entries = {}
            for member in members:
                safe_path(root, member.name)
                if not member.isfile():
                    if not member.isdir():
                        raise ValueError('Archive links are unsupported')
                    continue
                total += member.size
                if total > limit:
                    raise ValueError('Expanded archive exceeds limit')
                entries[member.name] = member
            for name, member in entries.items():
                if not name.endswith('/pathname'):
                    continue
                if member.size > 16384:
                    raise ValueError('Unity pathname too long')
                target = safe_path(root, archive.extractfile(member).read().decode('utf-8').strip())
                asset = entries.get(name.rsplit('/', 1)[0] + '/asset')
                if asset:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with archive.extractfile(asset) as stream, target.open('xb') as output:
                        shutil.copyfileobj(stream, output)
    else:
        with zipfile.ZipFile(source) as archive:
            entries = archive.infolist()
            if len(entries) > 100000:
                raise ValueError('Too many archive entries')
            for entry in entries:
                target = safe_path(root, entry.filename)
                if (entry.external_attr >> 16) & 0o170000 == 0o120000:
                    raise ValueError('Archive links are unsupported')
                total += entry.file_size
                if total > limit:
                    raise ValueError('Expanded archive exceeds limit')
                if not entry.is_dir():
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with archive.open(entry) as stream, target.open('xb') as output:
                        shutil.copyfileobj(stream, output)


def validate_glb(path):
    data = path.read_bytes()
    if len(data) < 20 or struct.unpack('<4sII', data[:12]) != (b'glTF', 2, len(data)):
        raise ValueError(f'Invalid GLB header: {path.name}')
    offset = 12
    document = None
    while offset < len(data):
        if offset + 8 > len(data):
            raise ValueError('Truncated GLB chunk')
        size, kind = struct.unpack('<II', data[offset:offset + 8])
        offset += 8
        if size % 4 or offset + size > len(data):
            raise ValueError('Invalid GLB chunk size')
        if document is None:
            if kind != 0x4E4F534A:
                raise ValueError('GLB must start with JSON')
            document = json.loads(data[offset:offset + size])
        offset += size
    if document.get('asset', {}).get('version') != '2.0':
        raise ValueError('Expected glTF 2.0')
    if any('uri' in item for key in ('buffers', 'images') for item in document.get(key, [])):
        raise ValueError('Output must embed all buffers and images')
    return {'hash': hashlib.sha256(data).hexdigest(), 'bytes': len(data),
            'animations': len(document.get('animations', [])),
            'requiredExtensions': document.get('extensionsRequired', [])}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', choices=['unity', 'unreal'])
    parser.add_argument('source', help='Local file/directory or direct HTTP(S) download URL')
    parser.add_argument('--output', required=True, help='New output directory')
    parser.add_argument('--target', choices=['threejs', 'babylonjs', 'playcanvas'], default='babylonjs')
    parser.add_argument('--blender', default='blender')
    parser.add_argument('--unreal', help='UnrealEditor-Cmd executable; requires trusted project and plugins')
    parser.add_argument('--asset', action='append', default=[], help='Unreal object path, repeatable')
    parser.add_argument('--max-bytes', type=int, default=2 * 1024**3)
    parser.add_argument('--timeout', type=int, default=900)
    args = parser.parse_args(argv)
    if args.max_bytes <= 0 or args.timeout <= 0:
        parser.error('Limits must be positive')
    output = Path(args.output).resolve()
    if output.exists():
        raise ValueError('Output must be a new directory')
    with tempfile.TemporaryDirectory(prefix='infinite-assets-') as temp:
        work = Path(temp)
        parsed = urllib.parse.urlparse(args.source)
        if parsed.scheme in ('http', 'https'):
            source = work / (Path(urllib.parse.unquote(parsed.path)).name or 'download.zip')
            with urllib.request.urlopen(args.source, timeout=60) as response, source.open('wb') as stream:
                if urllib.parse.urlparse(response.url).scheme not in ('http', 'https'):
                    raise ValueError('Invalid download redirect')
                size = 0
                while chunk := response.read(1024 * 1024):
                    size += len(chunk)
                    if size > args.max_bytes:
                        raise ValueError('Download exceeds limit')
                    stream.write(chunk)
            provenance = parsed._replace(query='', fragment='', netloc=parsed.hostname or '').geturl()
        else:
            source = Path(args.source).resolve(strict=True)
            provenance = str(source)
        if source.suffix.lower() in ('.zip', '.unitypackage'):
            root = work / 'extracted'
            root.mkdir()
            unpack(source, root, args.max_bytes)
        else:
            root = source
        stage = work / 'output'
        stage.mkdir()
        if args.unreal:
            if args.engine != 'unreal' or not args.asset:
                raise ValueError('--unreal requires Unreal input and --asset object paths')
            projects = list(root.rglob('*.uproject')) if root.is_dir() else [root]
            if len(projects) != 1 or projects[0].suffix != '.uproject':
                raise ValueError('Provide exactly one compatible .uproject')
            env = dict(os.environ, INFINITE_ASSET_OUTPUT=str(stage), INFINITE_UNREAL_ASSETS=json.dumps(args.asset))
            script = Path(__file__).with_name('export-unreal-assets.py')
            subprocess.run([args.unreal, str(projects[0]), '-unattended', '-ExecutePythonScript=' + str(script)],
                           check=True, timeout=args.timeout, env=env)
        else:
            models = sorted(p for p in root.rglob('*') if p.is_file() and p.suffix.lower() in MODELS) if root.is_dir() else ([root] if root.suffix.lower() in MODELS else [])
            if not models:
                raise ValueError('No source models. Native Unreal assets need --unreal and a matching project; Unity serialized assets need a Unity exporter or extraction tool.')
            for index, model in enumerate(models):
                target = stage / f'{index:04d}-{model.stem}.glb'
                if model.suffix.lower() == '.glb':
                    shutil.copyfile(model, target)
                else:
                    subprocess.run([args.blender, '--background', '--factory-startup', '--disable-autoexec',
                                    '--python-exit-code', '1', '--python', str(Path(__file__).with_name('export-blender-assets.py')),
                                    '--', str(model), str(target), str(root if root.is_dir() else root.parent)], check=True, timeout=args.timeout)
        files = sorted(stage.glob('*.glb'))
        if not files:
            raise ValueError('Exporter produced no GLB files')
        records = [dict(file=p.name, **validate_glb(p)) for p in files]
        manifest = {'version': 1, 'sourceEngine': args.engine, 'source': provenance,
                    'target': args.target, 'format': 'glb', 'assets': records,
                    'warnings': ['Review materials, scale, rigs and animation in the target renderer before publication.',
                                 'Scripts, shaders, gameplay and native prefab behavior are not converted.']}
        (stage / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(stage, output)
        print(json.dumps({'output': str(output), 'assets': len(files)}))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(f'Asset conversion failed: {error}', file=sys.stderr)
        sys.exit(1)
