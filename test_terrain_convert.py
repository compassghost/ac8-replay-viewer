"""Tests for terrain_convert.py on made-up height data. usage: python test_terrain_convert.py"""
import array
import base64
import contextlib
import io
import json
import pathlib
import struct
import tempfile
import unittest

import terrain_convert as t

# a made-up map: open sea with one rectangular 50 m island, columns 100-299 and rows 200-399
ISLAND = [50.0 if 100 <= i % t.SIZE < 300 and 200 <= i // t.SIZE < 400 else 0.0 for i in range(t.SIZE * t.SIZE)]
RAW = struct.pack(f'<{len(ISLAND)}e', *ISLAND)
HEADER = struct.pack('<iiiBBq', t.SIZE, t.SIZE, 1, 6, 0, t.RAW_BYTES)
# laid out like an exported package: a placeholder's pixel format name first, then the real image's
PACKAGE = b'\0' * 500 + b'PF_DXT1\0' + b'\1' * 40 + b'PF_DXT1\0' + HEADER + RAW + b'\0' * 16


def heights_of(mesh):
    grid = array.array('h')
    grid.frombytes(base64.b64decode(mesh['heights']))
    return grid


class TerrainConvertTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = pathlib.Path(folder.name)

    def write(self, name, data):
        path = self.folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path

    def run_main(self, *args):
        with contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()):
            t.main([str(a) for a in args])
        return out.getvalue()

    def test_package_and_raw_load_alike(self):
        package = t.load(self.write('T_Map21_HeightMapMesh_I26.uasset', PACKAGE))
        self.assertEqual(package, t.load(self.write('Map21.r16f', RAW)))
        self.assertEqual(package[200 * t.SIZE + 100], 50)

    def test_bad_files_are_refused(self):
        for name, data in (('T_Map07_HeightMesh_I26.uasset', PACKAGE[:-100]), ('Map07.raw', RAW[:-2]),
                           ('Map08.raw', b'\xff' * t.RAW_BYTES)):
            with self.assertRaises(ValueError):
                t.load(self.write(name, data))

    def test_maps_are_found_by_name(self):
        for name in ('a/T_Map07_HeightMesh_I26.uasset', 'b/Map20_ms25_1.raw', 'T_Map21_HeightMapMesh_I26.uasset',
                     'SM_Map05_HeightMapMesh_I04.uasset', 'MI_Bri_HeightMap_Ms001.uasset', 'notes.txt'):
            self.write(name, b'')
        self.assertEqual(sorted(t.find_maps(self.folder)), ['Map07', 'Map20_ms25_1', 'Map21'])
        self.write('c/Map07.raw', b'')
        with self.assertRaises(ValueError):
            t.find_maps(self.folder)

    def test_surface_is_cropped_to_the_land(self):
        mesh = t.surface(ISLAND, (100, 0, 0))
        self.assertEqual((mesh['cols'], mesh['rows'], mesh['x0'], mesh['y0'], mesh['step']), (204, 204, 9800, 19800, 100))
        self.assertEqual((mesh['low'], mesh['high'], mesh['sea'], mesh['interval']), (0, 50, True, 10))
        grid = heights_of(mesh)
        self.assertEqual((len(grid), grid[0], grid[2 * 204 + 2], sum(1 for v in grid if v)), (204 * 204, 0, 50, 200 * 200))

    def test_large_land_is_halved_unless_kept_whole(self):
        land = [1000.0] * (t.SIZE * t.SIZE)
        half, whole = t.surface(land, (100, 0, 0)), t.surface(land, (100, 0, 0), 100)
        self.assertEqual((half['cols'], half['step'], half['x0']), (512, 200, 50))
        self.assertNotIn('sea', half)
        self.assertEqual((whole['cols'], whole['step'], whole['x0']), (1024, 100, 0))

    def test_outline_follows_the_coast(self):
        rings = t.outline(ISLAND, (100, 0, 0), 25)
        self.assertEqual(len(rings), 1)
        xs, ys = [p[0] for p in rings[0]], [p[1] for p in rings[0]]
        self.assertEqual((min(xs), max(xs), min(ys), max(ys)), (9950, 29950, 19950, 39950))
        self.assertEqual(t.outline(ISLAND, (100, 0, 0), 25, (600, 700, 600, 700)), [])

    def test_command_writes_the_listed_missions_and_keeps_existing_files(self):
        self.write('maps/T_Map08_HeightMapMesh_I26.uasset', PACKAGE)
        out = self.folder / 'local' / 'terrain.json'
        said = self.run_main(self.folder / 'maps', '--out', out)
        layer = json.loads(out.read_text(encoding='utf-8'))
        self.assertEqual(sorted(layer['missions'], key=int), ['6', '9', '10', '30'])
        self.assertEqual(len(layer['missions']['6']['rings']), 1)
        self.assertIn('skipped, no file for Map21: Mission 26, 28', said)
        before = out.read_bytes()
        with self.assertRaises(SystemExit):
            self.run_main(self.folder / 'maps', '--out', out)
        self.assertEqual(out.read_bytes(), before)
        self.run_main(self.folder / 'maps', '--out', out, '--force')

    def test_nothing_found_writes_nothing(self):
        out = self.folder / 'terrain.json'
        with self.assertRaises(SystemExit):
            self.run_main(self.folder, '--out', out)
        self.assertFalse(out.exists())


if __name__ == '__main__':
    unittest.main()
