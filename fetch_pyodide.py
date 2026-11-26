"""Download the pinned Pyodide runtime used by the in-browser save converter, verifying each file's SHA-256.

The GitHub Pages workflow runs this at deploy time; the files are not stored in the repository. Running it locally is only
needed to try the in-browser converter on your own web server (native conversion with the other scripts does not need it).

Usage: python fetch_pyodide.py [target folder, default ./pyodide]
"""
import hashlib, pathlib, sys, urllib.request

VERSION = '314.0.8'
BASE = f'https://cdn.jsdelivr.net/npm/pyodide@{VERSION}/'
FILES = {   # name: SHA-256
    'pyodide.mjs': '1bb8cc14f9405aaa7cd4e00c12edd0a8539de9cc026618d6ee5a9663f367dc70',
    'pyodide.asm.mjs': '22514b8be6980e28a02c8b1d6387ce8dfe666fc4edf8d547cff5dce29ff4d972',
    'pyodide.asm.wasm': 'e14d49ceca9b4a0e274ea918f3a898de2d3880b6e5573a6cfe1a2267ecc70329',
    'python_stdlib.zip': '2bd3394a145bfbbe5bbc9d9d6ab9136abbb986c6fef6c142b3a2962227aa5c28',
    'pyodide-lock.json': '5dc2fc119108bc148c7457dc86e7675b5c87e1cafd420b9c34c1eaef7b36c010',
}


def main():
    if len(sys.argv) > 2 or any(a.startswith('-') for a in sys.argv[1:]):
        raise SystemExit(__doc__)
    target = pathlib.Path(sys.argv[1] if len(sys.argv) == 2 else pathlib.Path(__file__).with_name('pyodide'))
    target.mkdir(parents=True, exist_ok=True)
    for name, expected in FILES.items():
        path = target / name
        if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == expected:
            print(f'{name}: already present')
            continue
        request = urllib.request.Request(BASE + name, headers={'User-Agent': 'fetch-pyodide'})
        with urllib.request.urlopen(request, timeout=120) as response:
            data = response.read()
        actual = hashlib.sha256(data).hexdigest()
        if actual != expected:
            raise SystemExit(f'{name}: checksum mismatch (expected {expected}, got {actual}); nothing written for this file')
        path.write_bytes(data)
        print(f'{name}: {len(data):,} bytes')
    print(f'Pyodide {VERSION} is in {target}')


if __name__ == '__main__':
    main()
