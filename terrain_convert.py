"""Turns debriefing height maps that you exported from your own copy of the game into a terrain file for the viewer.

usage: python terrain_convert.py <folder-with-height-maps> [--out local/terrain.json] [--force]

This script only reads files that are already exported. It does not open or decrypt the game's archives, contains no key, and
comes with no game data. Exporting the height maps is up to you and may be restricted by the game's license and your local law.
What it writes is derived from the game's data, so keep it on your own computer. Load it with the viewer's Open terrain file
button.

The folder is searched, including subfolders, for either of:
  T_MapNN_HeightMapMesh_I26.uasset (or ..._HeightMesh_I26.uasset)  the texture package as exported, uncompressed
  MapNN*.raw or MapNN*.r16f                                        just its 1024 x 1024 little-endian half floats, row by row
Only the Python standard library is used.
"""
import argparse
import array
import base64
import json
import math
import pathlib
import re
import struct
import sys

SIZE = 1024
RAW_BYTES = SIZE * SIZE * 2
EXACT = 100000 / SIZE  # metres per pixel of a map 100 km wide
CENTRE = (EXACT, 511.5, 511.5)
PACKAGE_NAME = re.compile(r'T_(Map\d\d(?:_ms25_[12])?)_Height(?:Map)?Mesh_I26\.uasset', re.I)
RAW_NAME = re.compile(r'(?:T_)?(Map\d\d(?:_ms25_[12])?)(?!\d).*\.(?:raw|r16f)', re.I)

# Mission ID (mission number + 1): map, (metres per pixel, texture column and row under replay x 0, y 0), how it was placed.
# The placements were fitted by hand against recordings; "assumed" ones have not been checked against anything.
SURFACES = {
    1: ('Map01', CENTRE, 'assumed: no recording'),
    3: ('Map03', CENTRE, 'assumed centred: the recording fits several placements equally well'),
    4: ('Map05', (EXACT, 523.94, 467.02), 'uncertain: ground units on land, about two thirds within 15 m of the terrain height'),
    5: ('Map07', (136.5, 548.05, 437.29), 'fitted'),
    7: ('Map09', (97.6, 373.52, 746.21), 'fitted'),
    8: ('Map10', CENTRE, 'assumed: no recording'),
    13: ('Map12', CENTRE, 'assumed: no recording'),
    14: ('Map13', CENTRE, 'assumed: no recording'),
    15: ('Map13', CENTRE, 'assumed: no recording'),
    17: ('Map15', (EXACT, 610.0, 251.0), 'borrowed from M19: no recording'),
    18: ('Map16', (EXACT, 558.18, 511.38), 'fitted'),
    19: ('Map17', CENTRE, 'assumed: no recording'),
    20: ('Map15', (EXACT, 610.0, 251.0), 'placed from the in-game map'),
    22: ('Map17', (134.5, 613.8, 637.6), 'fitted to M21 ground units and ships; scale loosely held'),
    24: ('Map19', (EXACT, 379.55, 560.59), 'fitted'),
    25: ('Map20_ms25_1', (114.4, 423.9, 612.05), 'fitted'),
    26: ('Map20_ms25_2', (114.4, 423.9, 612.05), 'fitted'),
    31: ('Map07', (136.5, 548.05, 437.29), "shares M4's placement; only ships to check it"),
}
# maps kept at full resolution however much of them is land, with the contour spacing chosen for them
FULL_RESOLUTION = {20: 25, 24: 100}

# Flat coastlines instead of a surface: map, placement, height in metres that counts as land, texture window traced, how placed
ISLAND = (124.3, 523.229, 417.995)
OUTLINES = {
    6: ('Map08', CENTRE, 1.0, None, 'centred: agrees with the in-game map'),
    9: ('Map08', CENTRE, 1.0, None, "shares M5's placement, not checked"),
    10: ('Map08', CENTRE, 1.0, None, "shares M5's placement, not checked"),
    30: ('Map08', CENTRE, 1.0, None, "shares M5's placement"),
    27: ('Map21', ISLAND, 2.5, (400, 500, 470, 550), 'fitted; may be offset'),
    29: ('Map21', ISLAND, 2.5, (400, 500, 470, 550), 'fitted'),
}


def load(path):
    """The 1024 x 1024 heights in metres, row by row."""
    data = path.read_bytes()
    start = 0 if len(data) == RAW_BYTES and path.suffix.lower() != '.uasset' else None
    if start is None:
        # the package holds a tiny placeholder texture, then the real image behind a second pixel format name and a short header
        for found in re.finditer(rb'PF_DXT1\0', data):
            at = found.end()
            if at + 22 + RAW_BYTES > len(data):
                continue
            width, height, slices, kind, _, length = struct.unpack_from('<iiiBBq', data, at)
            if (width, height, slices, kind, length) == (SIZE, SIZE, 1, 6, RAW_BYTES):
                start = at + 22
                break
    if start is None:
        raise ValueError(f'{path.name}: no 1024 x 1024 height image found (is it exported uncompressed and complete?)')
    heights = struct.unpack_from(f'<{SIZE * SIZE}e', data, start)
    if not all(map(math.isfinite, heights)):
        raise ValueError(f'{path.name}: not a height image (it holds values that are not numbers)')
    return heights


def find_maps(folder):
    """{map name: file} for every height map under the folder."""
    found = {}
    for path in sorted(folder.rglob('*')):
        match = path.is_file() and (PACKAGE_NAME.fullmatch(path.name) or RAW_NAME.fullmatch(path.name))
        if not match:
            continue
        name = 'Map' + match.group(1)[3:].lower()
        if name in found:
            raise ValueError(f'two files for {name}: {found[name]} and {path}')
        found[name] = path
    return found


def surface(heights, placement, interval=None):
    """A height grid in whole metres, cropped to the land. Large maps are averaged to half resolution unless an interval is given,
    which keeps full resolution with that contour spacing."""
    scale, column, row = placement
    land = [i for i, v in enumerate(heights) if v >= .5]
    if not land:
        raise ValueError('the height map holds no land')
    coastal = len(land) < len(heights) * .995
    columns, lines = [i % SIZE for i in land], [i // SIZE for i in land]
    c0, c1 = max(0, min(columns) - 2), min(SIZE, max(columns) + 3)
    r0, r1 = max(0, min(lines) - 2), min(SIZE, max(lines) + 3)
    f = 1 if interval or (c1 - c0) * (r1 - r0) <= 480 * 480 else 2
    cols, rows = (c1 - c0) // f, (r1 - r0) // f
    grid = array.array('h')
    for j in range(rows):
        for i in range(cols):
            at = (r0 + j * f) * SIZE + c0 + i * f
            value = heights[at] if f == 1 else (heights[at] + heights[at + 1] + heights[at + SIZE] + heights[at + SIZE + 1]) / 4
            # sea stays 0; land keeps at least 1 m so it survives the rounding
            grid.append(0 if value < .5 else max(1, round(value)))
    top = max(grid)
    low = 0 if coastal else min(grid)
    if sys.byteorder == 'big':  # the viewer reads little-endian
        grid.byteswap()
    mesh = {'cols': cols, 'rows': rows, 'x0': round(scale * (c0 + (f - 1) / 2 - column), 1),
            'y0': round(scale * (r0 + (f - 1) / 2 - row), 1), 'step': round(scale * f, 3),
            'low': low, 'high': top, 'heights': base64.b64encode(grid.tobytes()).decode()}
    if coastal:
        mesh.update(sea=True, floor=0.3,
                    interval=interval or (10 if top <= 60 else 25 if top <= 250 else 100 if top <= 1200 else 250))
    return mesh


def outline(heights, placement, level, window=None):
    """Closed coastline rings in replay metres (marching squares at the given height). Beyond the texture counts as sea."""
    scale, column, row = placement
    c0, c1, r0, r1 = window or (-1, SIZE, -1, SIZE)

    def at(c, r):
        return heights[r * SIZE + c] if 0 <= c < SIZE and 0 <= r < SIZE else 0.0

    points, links = {}, {}
    for r in range(r0, r1):
        for c in range(c0, c1):
            corners = ((c, r), (c + 1, r), (c + 1, r + 1), (c, r + 1))
            values = [at(*p) for p in corners]
            above = [v >= level for v in values]
            if all(above) or not any(above):
                continue
            crossed = []
            for i in range(4):
                j = (i + 1) % 4
                if above[i] != above[j]:
                    a, b, va, vb = corners[i], corners[j], values[i], values[j]
                    key = (a, b) if a < b else (b, a)
                    t = (level - va) / (vb - va)
                    points[key] = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                    crossed.append(key)
            if len(crossed) == 4:
                joined = (sum(values) / 4 >= level) == above[0]
                segments = [(crossed[i], crossed[j]) for i, j in ([(0, 1), (2, 3)] if joined else [(3, 0), (1, 2)])]
            else:
                segments = [tuple(crossed)]
            for a, b in segments:
                links.setdefault(a, []).append(b)
                links.setdefault(b, []).append(a)
    rings, unused = [], dict.fromkeys(links)
    while unused:
        key = next(iter(unused))
        del unused[key]
        ring = [key]
        while True:
            key = next((n for n in links[key] if n in unused), None)
            if key is None:
                break
            del unused[key]
            ring.append(key)
        rings.append([points[k] for k in ring])
    rings.sort(key=len, reverse=True)
    return [[[round(scale * (c - column)), round(scale * (r - row))] for c, r in ring] for ring in rings]


def convert(maps, report=print):
    """The viewer's terrain layer for every mission whose map is among {map name: file}."""
    loaded, built, missions, missing = {}, {}, {}, {}
    for mission in sorted({*SURFACES, *OUTLINES}):
        flat = mission in OUTLINES
        name, placement = (OUTLINES if flat else SURFACES)[mission][:2]
        if name not in maps:
            missing.setdefault(name, []).append(mission - 1)
            continue
        if name not in loaded:
            loaded[name] = load(maps[name])
        how = (OUTLINES if flat else SURFACES)[mission][-1]
        shape = OUTLINES[mission][2:4] if flat else (FULL_RESOLUTION.get(mission),)
        key = (flat, name, placement, shape)  # missions sharing a map and placement are built once
        if key not in built:
            built[key] = (outline if flat else surface)(loaded[name], placement, *shape)
        missions[str(mission)] = {'metresPerPixel': round(placement[0], 4), 'placement': how, 'rings' if flat else 'mesh': built[key]}
        report(f'Mission {mission - 1:<2} {name:13} {"coastline" if flat else "surface":9}  {how}')
    for name, numbers in missing.items():
        report(f'skipped, no file for {name}: Mission ' + ', '.join(map(str, numbers)))
    return {'note': "Derived from the game's data, which belongs to its rights holders. For this computer only; do not publish.",
            'missions': missions}


def main(argv=None):
    parser = argparse.ArgumentParser(description='Convert exported debriefing height maps into a terrain file for the viewer.')
    parser.add_argument('folder', type=pathlib.Path, help='folder holding the height maps you exported')
    parser.add_argument('--out', type=pathlib.Path, default=pathlib.Path(__file__).resolve().parent / 'local' / 'terrain.json',
                        help='file to write (default: local/terrain.json beside this script)')
    parser.add_argument('--force', action='store_true', help='replace the output file if it exists')
    args = parser.parse_args(argv)
    if not args.folder.is_dir():
        parser.error(f'not a folder: {args.folder}')
    if args.out.exists() and not args.force:
        parser.error(f'{args.out} exists; add --force to replace it')
    try:
        maps = find_maps(args.folder)
        layer = convert(maps)
    except ValueError as problem:
        raise SystemExit(f'error: {problem}')
    if not layer['missions']:
        raise SystemExit(f'error: no height maps for any mission found under {args.folder}')
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(layer, separators=(',', ':')), encoding='utf-8')
    print(f'wrote {len(layer["missions"])} missions to {args.out} ({args.out.stat().st_size / 1048576:.1f} MB)')


if __name__ == '__main__':
    main()
