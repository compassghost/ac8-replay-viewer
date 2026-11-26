"""Convert one .sav to the viewer's JSON inside the browser (Pyodide), and export a replay as a standalone page. Runs the same scripts, in the same order, as the native steps in
RUNBOOK.md: ac8_replay (required), then attribute_kills, add_missiles and round_export (optional: a failure leaves the replay
playable and is reported as a warning). The browser calls convert() and wallpaper(); it is not a command-line tool.
"""
import contextlib, io, json, pathlib, re, sys

import ac8_replay, add_missiles, attribute_kills, round_export

STEPS = [
    ('Reading the save', ac8_replay, lambda sav, out: [sav, '--export', out], True),
    ('Inferring kill credit', attribute_kills, lambda sav, out: [sav, out], False),
    ('Adding projectiles', add_missiles, lambda sav, out: [sav, out], False),
    ('Compacting', round_export, lambda sav, out: [out, '--no-backup'], False),
]


def peek(sav):
    """JSON of what the save's header says (mission, length, recording time), read without decoding the replay, so the page can
    ask for confirmation before the long conversion."""
    try:
        raw = pathlib.Path(sav).read_bytes()
        if raw[:4] != b'GVAS':
            raise ac8_replay.FormatError('Not a GVAS save')
        tags = ac8_replay.find_tags(raw, 'ReplayFileHeader')
        outer = {t['name']: ac8_replay.tagged_value(t) for t in tags if t['name'] != 'Buffer'}
        if outer.get('SavedVersion') != 32:
            raise ac8_replay.FormatError(f'Unsupported SavedVersion {outer.get("SavedVersion")}')
        header = outer.get('ReplayFileHeader')
        if not isinstance(header, dict) or not isinstance(header.get('MissionID'), int):
            raise ac8_replay.FormatError('The replay header has no mission')
    except Exception as error:
        raise RuntimeError(f'Reading the save failed: {type(error).__name__}: {error}') from None
    created = header.get('CreationTime')   # Unreal date: 100 ns ticks since year 1, on the recording PC's local clock
    return json.dumps({
        'missionId': header['MissionID'],
        'duration': header.get('TotalReplayTime'),
        'recorded': (created - 621355968000000000) // 10000 if isinstance(created, int) and created > 621355968000000000 else None,
    })


def _fill(page, element, data):
    """Puts JSON into the page's empty (or already filled) <script type="application/json"> element. `<` is escaped, which is
    valid because JSON only has it inside strings, so the data cannot end the element early."""
    opening = b'<script type="application/json" id="' + element + b'">'
    start = page.find(opening)
    if start < 0:
        raise RuntimeError('This page has no data slot called ' + element.decode())
    start += len(opening)
    end = page.index(b'</script>', start)
    return page[:start] + data.replace(b'<', b'\\u003c') + page[end:]


def wallpaper(page, replay, settings, out):
    """Writes `out`: a copy of the viewer page with the replay JSON file and the view settings (a JSON string) inside it, marked
    to open with its interface hidden. It then runs from disk by itself."""
    data = pathlib.Path(replay).read_bytes()
    if not data.lstrip().startswith(b'{'):
        raise RuntimeError('The replay is not a JSON object')
    html = _fill(pathlib.Path(page).read_bytes(), b'sample', data)
    html = _fill(html, b'viewSettings', settings.encode('utf-8'))

    def mark(tag):
        attributes = re.sub(rb'\s+data-(?:standalone|hideui)(?:="[^"]*")?', b'', tag.group(1))
        return b'<html' + attributes + b' data-standalone data-hideui>'

    html, found = re.subn(rb'<html\b([^>]*)>', mark, html, count=1)
    if not found:
        raise RuntimeError('This page has no <html> tag')
    pathlib.Path(out).write_bytes(html)


def convert(sav, out, progress):
    """Writes the JSON to `out` and returns a list of warnings for steps that failed. progress(text) is called before each step."""
    warnings = []
    for number, (title, module, arguments, required) in enumerate(STEPS, 1):
        progress(f'{title} (step {number} of {len(STEPS)})')
        previous = sys.argv
        sys.argv = [module.__name__ + '.py', *arguments(sav, out)]
        before = pathlib.Path(out).read_bytes() if not required else None
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                module.main()
        except (Exception, SystemExit) as error:
            if required or isinstance(error, MemoryError):
                raise RuntimeError(f'{title} failed: {type(error).__name__}: {error}') from None
            pathlib.Path(out).write_bytes(before)
            warnings.append(f'{title} failed: {type(error).__name__}: {error}')
        finally:
            sys.argv = previous
    return warnings
