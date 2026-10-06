import importlib.util
import io
import json
from pathlib import Path
import struct
import tarfile
import tempfile
import threading
import unittest
import zipfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial

spec = importlib.util.spec_from_file_location('converter', Path(__file__).parents[1] / 'scripts/convert-assets.py')
converter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(converter)


def glb():
    document = json.dumps({'asset': {'version': '2.0'}, 'scenes': [{}], 'scene': 0}).encode()
    document += b' ' * (-len(document) % 4)
    return struct.pack('<4sIIII', b'glTF', 2, 20 + len(document), len(document), 0x4E4F534A) + document


class ConversionTests(unittest.TestCase):
    def test_unity_source_extraction_and_manifest(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            package = root / 'art.unitypackage'
            with tarfile.open(package, 'w:gz') as archive:
                for name, data in [('abc/pathname', b'Assets/model.glb'), ('abc/asset', glb())]:
                    entry = tarfile.TarInfo(name)
                    entry.size = len(data)
                    archive.addfile(entry, io.BytesIO(data))
            converter.main(['unity', str(package), '--output', str(root / 'out'), '--target', 'threejs'])
            manifest = json.loads((root / 'out/manifest.json').read_text())
            self.assertEqual(manifest['target'], 'threejs')
            self.assertEqual(manifest['assets'][0]['bytes'], len(glb()))

    def test_download_zip(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            with zipfile.ZipFile(root / 'art.zip', 'w') as archive:
                archive.writestr('model.glb', glb())
            server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=temp))
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                converter.main(['unreal', f'http://127.0.0.1:{server.server_port}/art.zip?secret=token', '--output', str(root / 'out'), '--target', 'playcanvas'])
                self.assertNotIn('secret', (root / 'out/manifest.json').read_text())
            finally:
                server.shutdown()
                server.server_close()
                thread.join()

    def test_traversal_and_expansion_limit(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for name, limit in [('../escape.glb', 10000), ('model.glb', 1), ('C:/escape.glb', 10000)]:
                with zipfile.ZipFile(root / 'bad.zip', 'w') as archive:
                    archive.writestr(name, glb())
                with self.assertRaises(ValueError):
                    converter.unpack(root / 'bad.zip', root / 'extract', limit)

    def test_invalid_output_not_published(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'bad.glb').write_bytes(b'not glb')
            with self.assertRaises(ValueError):
                converter.main(['unity', str(root / 'bad.glb'), '--output', str(root / 'out')])
            self.assertFalse((root / 'out').exists())


if __name__ == '__main__':
    unittest.main()
