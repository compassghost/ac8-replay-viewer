"""Convert one .sav to the viewer's JSON inside the browser (Pyodide). Runs the same scripts, in the same order, as the native steps in
RUNBOOK.md: ac8_replay (required), then attribute_kills, add_missiles and round_export (optional: a failure leaves the replay
playable and is reported as a warning). The browser calls convert(); it is not a command-line tool.
"""
import contextlib, io, pathlib, sys

import ac8_replay, add_missiles, attribute_kills, round_export

STEPS = [
    ('Reading the save', ac8_replay, lambda sav, out: [sav, '--export', out], True),
    ('Inferring kill credit', attribute_kills, lambda sav, out: [sav, out], False),
    ('Adding projectiles', add_missiles, lambda sav, out: [sav, out], False),
    ('Compacting', round_export, lambda sav, out: [out, '--no-backup'], False),
]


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
